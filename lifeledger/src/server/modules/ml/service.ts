// Member 1 · Farhan — Cash-Flow Analysis: the machine-learning layer (the only public door to modules/ml).
// train()   reads the 28,800 household-months from the database, fits the models on 80% of the households, tests
//           them on the other 20% (households the models never saw) and stores weights + test results in MlModel.
// insight() applies the stored models to one user's own tracker history: this month's and next month's spending,
//           the chance of spending more than they earn, and how they compare with the 40 most similar households.
// The models only produce numbers from data; the insights engine words them and Claude may reword them further.
import { ApiError } from "@/server/core/http";
import { formatBDT, formatTaka, toTaka } from "@/server/core/money";
import { fmtMonth, monthKey, monthRange, now, today } from "@/server/core/time";
import * as cashflow from "@/server/modules/cashflow/service";
import * as onboarding from "@/server/modules/onboarding/service";
import { generateHouseholds, HIES_2022, spentOf } from "./dataset";
import * as repo from "./repo";
import {
  addMonthKey, auc, fitLogistic, fitRidge, forecastFeatures, forecastSamples, FORECAST_FEATURES, FORECAST_LABELS, mape, median, nearestPeers,
  percentileOf, predictLogistic, predictRidge, RISK_FEATURES, RISK_LABELS, riskFeatures, riskSamples, type Logistic, type MonthRow, type Ridge,
} from "./rules";

export const SOURCE = "Synthetic households calibrated to the BBS Household Income and Expenditure Survey 2022";
const bdt = (taka: number) => formatTaka(Math.round(Math.max(0, taka)));
const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 100))}%`;
const isTest = (householdId: number) => householdId % 5 === 0; // every fifth household is kept back for testing

// ── Dataset and training ──

/** Generate the 1,200 households again and store them (the seed calls this; admins can too). */
export async function rebuildDataset() {
  return repo.replaceDataset(generateHouseholds());
}

/** Fit all three models from the stored dataset, test them, and save weights + results. */
export async function train() {
  const all = await repo.histories();
  if (all.length === 0) throw new ApiError(409, "The training dataset is empty — rebuild it first");
  const rowsOf = (h: (typeof all)[number]): MonthRow[] => h.months.map((m) => ({ month: m.month, income: m.income, spent: spentOf(m) }));
  const train = all.filter((h) => !isTest(h.id));
  const test = all.filter((h) => isTest(h.id));
  const trainedAt = now(); // the app clock (SIM_TIME in demos), like every other date shown
  const results = [];

  // 1. Spending forecast for this month (horizon 1) and next month (horizon 2).
  for (const horizon of [1, 2]) {
    const tr = forecastSamples(train.map(rowsOf), horizon);
    const te = forecastSamples(test.map(rowsOf), horizon);
    const model = fitRidge(tr.X, tr.y, FORECAST_FEATURES);
    const predicted = te.X.map((x, i) => te.avg[i] * (1 + predictRidge(model, x).value));
    const metrics = { testRows: te.X.length, errorPct: mape(predicted, te.actual), averageErrorPct: mape(te.avg, te.actual), lastMonthErrorPct: mape(te.last, te.actual) };
    await repo.saveModel(`spend-forecast-${horizon}`, "ridge", model, metrics, tr.X.length, trainedAt);
    results.push({ name: `spend-forecast-${horizon}`, rows: tr.X.length, ...metrics });
  }

  // 2. Overspend risk: will next month's spending be above its income?
  const riskInput = (hs: typeof all) => riskSamples(hs.map((h) => ({ rows: rowsOf(h), dependants: h.dependants, loan: h.months.map((m) => m.debt) })));
  const tr = riskInput(train);
  const te = riskInput(test);
  const model = fitLogistic(tr.X, tr.y, RISK_FEATURES);
  const scores = te.X.map((x) => predictLogistic(model, x).p);
  const metrics = {
    testRows: te.X.length, auc: auc(scores, te.y),
    accuracyPct: Math.round((scores.filter((p, i) => (p >= 0.5 ? 1 : 0) === te.y[i]).length / te.X.length) * 1000) / 10,
    overspendRatePct: Math.round((te.y.reduce((a, b) => a + b, 0) / te.y.length) * 1000) / 10,
  };
  await repo.saveModel("overspend-risk", "logistic", model, metrics, tr.X.length, trainedAt);
  results.push({ name: "overspend-risk", rows: tr.X.length, ...metrics });

  return { trainedAt, households: all.length, trainHouseholds: train.length, testHouseholds: test.length, models: results };
}

/** What the models are, what they were trained on and how well they did on unseen households. */
export async function modelCard() {
  const [size, models] = await Promise.all([repo.datasetSize(), repo.models()]);
  return {
    source: SOURCE,
    calibration: `Average monthly household income ${formatBDT(BigInt(HIES_2022.income) * 100n)} (urban ${formatBDT(BigInt(HIES_2022.urbanIncome) * 100n)}, rural ${formatBDT(BigInt(HIES_2022.ruralIncome) * 100n)}), consumption ${formatBDT(BigInt(HIES_2022.consumption) * 100n)}, food ${Math.round(HIES_2022.foodShare * 1000) / 10}% of spending`,
    ...size,
    models: models.map((m) => {
      const w = m.weights as unknown as Ridge | Logistic;
      const labels: Record<string, string> = m.kind === "ridge" ? FORECAST_LABELS : RISK_LABELS;
      return {
        name: m.name, kind: m.kind, rows: m.rows, trainedAt: m.trainedAt, metrics: m.metrics,
        weights: w.features.map((f, j) => ({ feature: f, label: labels[f], weight: Math.round(w.coef[j] * 1000) / 1000 })),
      };
    }),
  };
}

// ── One user's insight ──

type UserMonth = MonthRow & { essentials: number; discretionary: number; debt: number };

/** The user's complete months (oldest first), from their first month with any money recorded. */
async function userMonths(userId: string): Promise<UserMonth[]> {
  const history = await cashflow.monthlyHistory(userId, 7);
  const full = history.slice(0, -1).map((h) => ({
    month: h.month, income: toTaka(h.income), spent: toTaka(h.spent), essentials: toTaka(h.essentials), discretionary: toTaka(h.discretionary), debt: toTaka(h.debt),
  }));
  const first = full.findIndex((m) => m.income > 0 || m.spent > 0);
  return first === -1 ? [] : full.slice(first);
}

/** "spend-forecast-1" etc. from the database, or null before the first training run. */
async function loadModels() {
  const rows = await repo.models();
  const get = <T>(name: string) => (rows.find((r) => r.name === name)?.weights ?? null) as T | null;
  const metric = (name: string) => (rows.find((r) => r.name === name)?.metrics ?? null) as Record<string, number> | null;
  return { f1: get<Ridge>("spend-forecast-1"), f2: get<Ridge>("spend-forecast-2"), risk: get<Logistic>("overspend-risk"), m1: metric("spend-forecast-1"), mRisk: metric("overspend-risk"), rows: rows.find((r) => r.name === "spend-forecast-1")?.rows ?? 0 };
}

/** Area for the peer search from the city typed in onboarding. */
const areaOf = (city: string | undefined) => (/dhaka/i.test(city ?? "") ? "Dhaka" : /chatt|chitt/i.test(city ?? "") ? "Chattogram" : "Other city");

export async function insight(userId: string) {
  const [models, months, answers, plan, size] = await Promise.all([loadModels(), userMonths(userId), onboarding.latestAnswers(userId), onboarding.planningInputs(userId), repo.datasetSize()]);
  if (!models.f1 || !models.f2 || !models.risk) return { ready: false as const, reason: "The models have not been trained yet." };
  if (months.length < 3) return { ready: false as const, reason: `Forecasts need three complete months of history; you have ${months.length}.` };

  const thisMonth = monthKey(today());
  const nextMonth = addMonthKey(thisMonth, 1);
  const monthName = (m: string) => fmtMonth(monthRange(m).start).split(" ")[0];

  // 1. Spending forecast: your 3-month average × (1 + what the model adds for each input).
  const forecastFor = (model: Ridge, target: string) => {
    const f = forecastFeatures(months, target)!;
    const p = predictRidge(model, f.x);
    const amount = f.avg3 * (1 + p.value);
    const drivers = [
      { label: "Usual month-to-month change", change: model.intercept },
      ...FORECAST_FEATURES.map((k, j) => ({ label: FORECAST_LABELS[k], change: p.parts[j] })),
    ].filter((d) => Math.abs(d.change) >= 0.005).map((d) => ({ label: d.label, changeText: pct(d.change), up: d.change > 0 }));
    return { month: target, label: monthName(target), amount: Math.round(amount), amountText: bdt(amount), changeText: pct(p.value), drivers };
  };
  const avg3 = forecastFeatures(months, thisMonth)!.avg3;
  const now = forecastFor(models.f1, thisMonth);
  const next = forecastFor(models.f2, nextMonth);

  // 2. Overspend risk for this month.
  const dependants = plan?.dependents ?? 0;
  const x = riskFeatures(months, thisMonth, dependants, months[months.length - 1].debt)!;
  const r = predictLogistic(models.risk, x);
  const riskPct = Math.round(r.p * 100);
  // Eid is a yes/no input, so say which one applies ("No Eid in November" lowers the risk vs an average month).
  const riskLabel = (k: (typeof RISK_FEATURES)[number], j: number) => (k === "eidMonth" ? (x[j] ? `Eid falls in ${now.label}` : `No Eid in ${now.label}`) : RISK_LABELS[k]);
  const riskDrivers = RISK_FEATURES.map((k, j) => ({ label: riskLabel(k, j), push: r.parts[j] }))
    .filter((d) => Math.abs(d.push) >= 0.1).sort((a, b) => Math.abs(b.push) - Math.abs(a.push)).slice(0, 3)
    .map((d) => ({ label: d.label, up: d.push > 0, text: d.push > 0 ? "raises the risk" : "lowers the risk" }));

  // 3. Households like you: the 40 nearest in the dataset, compared on shares of income (last up to 6 months).
  const last6 = months.slice(-6);
  const income = last6.reduce((a, m) => a + m.income, 0);
  const share = (k: "essentials" | "discretionary" | "debt") => (income > 0 ? Math.round((last6.reduce((a, m) => a + m[k], 0) / income) * 1000) / 10 : 0);
  const mine = { essentialsPct: share("essentials"), discretionaryPct: share("discretionary"), debtPct: share("debt") };
  const myKept = Math.round((100 - mine.essentialsPct - mine.discretionaryPct - mine.debtPct) * 10) / 10;
  const married = answers?.answers.household.marital === "Married" ? 1 : 0;
  const peers = nearestPeers(
    { avgIncome: income / Math.max(1, last6.length), members: 1 + married + dependants, dependants, area: areaOf(answers?.answers.housing.city), incomeType: plan?.incomeType ?? "SALARY" },
    await repo.peerRows(),
  );
  const peerMedian = (k: "essentialsPct" | "discretionaryPct" | "debtPct" | "savedPct") => Math.round(median(peers.map((p) => p[k])) * 10) / 10;
  const keptPercentile = percentileOf(myKept, peers.map((p) => p.savedPct));
  const compare = [
    { key: "essentials", label: "Needs", tone: "blue", you: mine.essentialsPct, peers: peerMedian("essentialsPct") },
    { key: "discretionary", label: "Wants", tone: "amber", you: mine.discretionaryPct, peers: peerMedian("discretionaryPct") },
    { key: "debt", label: "Loan installments", tone: "red", you: mine.debtPct, peers: peerMedian("debtPct") },
    { key: "kept", label: "Kept (income − spending)", tone: "green", you: myKept, peers: peerMedian("savedPct") },
  ];
  const wantsGap = Math.round((mine.discretionaryPct - peerMedian("discretionaryPct")) * 10) / 10;
  const avgIncome = income / Math.max(1, last6.length);

  return {
    ready: true as const,
    averageText: bdt(avg3),
    thisMonth: now,
    nextMonth: next,
    forecastText: `The forecast model expects about ${now.amountText} of spending in ${now.label} and ${next.amountText} in ${next.label} (your 3-month average is ${bdt(avg3)}).`,
    risk: {
      pct: riskPct,
      band: riskPct >= 50 ? "High" : riskPct >= 25 ? "Medium" : "Low",
      tone: riskPct >= 50 ? "red" : riskPct >= 25 ? "amber" : "green",
      text: `${riskPct}% chance that ${now.label}'s spending ends above its income.`,
      drivers: riskDrivers,
    },
    peers: {
      count: peers.length,
      compare,
      keptPercentile,
      wantsGap,
      // Closing half of the extra on wants, in taka a month (used by the PEER suggestion).
      wantsHalfGap: wantsGap > 0 ? Math.round((avgIncome * wantsGap) / 200) : 0,
      text: `You keep ${myKept}% of your income; that is more than ${keptPercentile}% of the ${peers.length} households most like yours (similar income, household size, area and type of income).`,
    },
    model: {
      households: size.households, months: size.months, rows: models.rows, source: SOURCE,
      errorPct: models.m1?.errorPct ?? null, averageErrorPct: models.m1?.averageErrorPct ?? null, auc: models.mRisk?.auc ?? null,
      text: `Trained on ${size.households.toLocaleString("en-US")} households (${size.months.toLocaleString("en-US")} months). On households it never saw, the forecast was off by ${models.m1?.errorPct}% on average, against ${models.m1?.averageErrorPct}% for a plain 3-month average.`,
    },
  };
}

export type MlInsight = Awaited<ReturnType<typeof insight>>;

const TYPE_NAME: Record<string, string> = { SALARY: "salaried", FREELANCE: "freelance", BUSINESS: "business", STUDENT: "student" };

/**
 * Income against "people in your position": the 40 households in the dataset closest in household size,
 * dependants, area and type of work, chosen without looking at income (incomeWeight 0), so the comparison is fair.
 * For each of the user's months it gives those households' median income that month; the dataset ends in
 * October 2026, so a later month uses the same month a year earlier (seasons like Eid stay in place).
 */
export async function incomePeers(userId: string, months: { month: string; label: string; income: number }[], average: number) {
  const [answers, plan, rows] = await Promise.all([onboarding.latestAnswers(userId), onboarding.planningInputs(userId), repo.peerRows()]);
  if (!rows.length || !months.length) return null;
  const dependants = plan?.dependents ?? 0;
  const married = answers?.answers.household.marital === "Married" ? 1 : 0;
  const area = areaOf(answers?.answers.housing.city);
  const incomeType = plan?.incomeType ?? "SALARY";
  const peers = nearestPeers({ avgIncome: 0, members: 1 + married + dependants, dependants, area, incomeType }, rows, 40, 0);
  const history = await repo.peerMonthlyIncome(peers.map((p) => p.id));
  const known = new Set(history.map((h) => h.month));
  const medianIn = (month: string) => {
    let m = month;
    while (!known.has(m) && m > "2000-01") m = addMonthKey(m, -12);
    return Math.round(median(history.filter((h) => h.month === m).map((h) => h.income)));
  };
  const typical = Math.round(median(peers.map((p) => p.avgIncome)));
  const percentile = percentileOf(average, peers.map((p) => p.avgIncome));
  const who = `${peers.length} ${TYPE_NAME[incomeType] ?? ""} households in ${area === "Other city" ? "other cities" : area} with ${1 + married + dependants} member${married + dependants ? "s" : ""}`;
  return {
    count: peers.length,
    who,
    typical, typicalText: bdt(typical),
    percentile,
    chart: months.map((m) => ({ x: m.label, you: m.income, peers: medianIn(m.month) })),
    tip: {
      key: "peers",
      tone: percentile < 25 ? ("amber" as const) : percentile >= 75 ? ("green" as const) : ("blue" as const),
      title: percentile < 25 ? "Below people in your position" : percentile >= 75 ? "Ahead of people in your position" : "In line with people in your position",
      text: `A typical month for ${who} is ${bdt(typical)}; your ${bdt(average)} average is more than ${percentile}% of them.${percentile < 25 ? " Raising your rate or adding a second source would close the gap." : ""}`,
    },
    source: SOURCE,
  };
}
