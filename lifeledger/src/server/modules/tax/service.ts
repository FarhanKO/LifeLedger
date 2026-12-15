// Member 3 · Taufiqur — Tax Rebate & Investment Planner + Grow Your Money + Where to Invest.
// The NBR rules (slabs, limits, rebate caps) and the investment options are admin reference data in the database;
// income comes from the tracker, taxpayer type and city from the assessment; every number is computed by ./rules (no AI).
import type { InvestmentOption, Prisma, TaxYear } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { ceilTo, formatBDT, percent, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addMonths, daysBetween, fmtDay, fmtLong, parseYmd, today, ymd } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import * as goals from "@/server/modules/goals/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { computeTax, fiscalYearOf, projection, riskProfile, suitableOptions, whatToInvest, type RiskProfile, type Slab, type TaxInputs, type TaxYearRules } from "./rules";

export const CATEGORY_LABEL: Record<string, string> = {
  GENERAL: "General taxpayer", WOMAN_SENIOR: "Woman / senior citizen (65+)", DISABLED: "Person with disability", FREEDOM_FIGHTER: "Gazetted freedom fighter",
};
export const LOCATION_LABEL: Record<string, string> = { DHAKA_CTG: "Dhaka / Chattogram city corporation", OTHER_CITY: "Other city corporation", ELSEWHERE: "Elsewhere" };
const PROFILE_TEXT: Record<RiskProfile, string> = {
  CONSERVATIVE: "Conservative — protect what you have; government-backed savings first.",
  BALANCED: "Balanced — mostly safe options with some mutual funds for growth.",
  GROWTH: "Growth — comfortable with ups and downs for higher long-term returns.",
};

/** The five-question risk quiz (each answer scores 1–3). */
export const QUIZ = [
  { q: "If your investment fell 20% in a month, you would…", a: ["Sell everything", "Wait and see", "Buy more"] },
  { q: "When will you need most of this money?", a: ["Within 2 years", "In 3–5 years", "After 5 years"] },
  { q: "How steady is your income?", a: ["Irregular", "Mostly steady", "Very steady"] },
  { q: "Your emergency fund covers…", a: ["Less than 3 months", "3–6 months", "More than 6 months"] },
  { q: "What matters most to you?", a: ["Not losing money", "A balance", "The highest return"] },
];

// ── Reference data ──

/**
 * The rules for today's fiscal year (July–June). If the admin has not added that year yet, the active year is used
 * and the planner says so, instead of quietly applying last year's slabs.
 */
async function activeYear(): Promise<TaxYear & { stale: boolean }> {
  const current = fiscalYearOf(today());
  const y = (await prisma.taxYear.findUnique({ where: { label: current } })) ?? (await prisma.taxYear.findFirst({ where: { active: true } }));
  if (!y) throw new ApiError(404, "The tax year rules are missing — the admin needs to add them");
  return { ...y, stale: y.label !== current };
}

function rulesOf(y: TaxYear): TaxYearRules {
  return {
    taxFree: y.taxFree as Record<string, number>, slabs: y.slabs as Slab[], salaryExemptCap: y.salaryExemptCap,
    rebateIncomePct: y.rebateIncomePct, rebateInvestPct: y.rebateInvestPct, rebateCap: y.rebateCap, minimumTax: y.minimumTax as Record<string, number>,
    freelanceExempt: y.freelanceExempt,
  };
}

/** Income categories the planner reads from the tracker. Remittance and family support are not taxable income. */
const TAXED = {
  salary: ["Salary"],
  business: ["Business income"],
  freelance: ["Freelance income"],
  other: ["Interest & profit", "Rental income", "Other income"],
};

/** Income received so far this fiscal year, projected to twelve months (rounded to ৳100). Festival bonuses are not projected. */
async function projectedIncome(userId: string, y: TaxYear) {
  const t = today();
  const end = t < y.endsOn ? t : y.endsOn;
  const months = Math.max(1, (end.getUTCFullYear() - y.startsOn.getUTCFullYear()) * 12 + end.getUTCMonth() - y.startsOn.getUTCMonth());
  const until = addMonths(y.startsOn, months, 1);
  const sum = (only: string[]) => tracker.totalBetween(userId, "INCOME", y.startsOn, until, { only });
  const [salary, business, freelance, other, bonus] = await Promise.all([sum(TAXED.salary), sum(TAXED.business), sum(TAXED.freelance), sum(TAXED.other), sum(["Festival bonus"])]);
  const yearly = (p: Paisa) => ((p * 12n) / BigInt(months) / 10_000n) * 10_000n;
  return { grossSalary: yearly(salary), businessIncome: yearly(business), freelanceIncome: yearly(freelance), otherIncome: yearly(other), festivalBonus: bonus, months };
}

/** Minimum-tax area from the city typed in the assessment (city corporations other than Dhaka and Chattogram pay less). */
const OTHER_CITY_CORPORATIONS = /gazipur|narayan|khulna|rajshahi|sylhet|barish|barisal|rangpur|mymensingh|cumilla|comilla/i;
export function locationOf(city: string | undefined) {
  if (!city) return "DHAKA_CTG";
  if (/dhaka|chatt|chitt/i.test(city)) return "DHAKA_CTG";
  return OTHER_CITY_CORPORATIONS.test(city) ? "OTHER_CITY" : "ELSEWHERE";
}

/** The saved profile for the year, or an estimate: income from the tracker, taxpayer type and city from the assessment. */
async function profileFor(userId: string, y: TaxYear) {
  const saved = await prisma.taxProfile.findUnique({ where: { userId_fiscalYear: { userId, fiscalYear: y.label } } });
  if (saved) return { profile: saved, estimated: false };
  const [p, answers] = await Promise.all([projectedIncome(userId, y), onboarding.latestAnswers(userId)]);
  return {
    profile: {
      grossSalary: p.grossSalary, festivalBonus: p.festivalBonus, businessIncome: p.businessIncome, freelanceIncome: p.freelanceIncome, otherIncome: p.otherIncome,
      taxPaid: 0n, freelanceClaim: false,
      category: answers?.answers.household.taxpayer ?? "GENERAL", location: locationOf(answers?.answers.housing.city),
      riskProfile: null, riskAnswers: null,
    },
    estimated: true,
  };
}

/** Rebate-eligible investments this fiscal year: each option counts up to its own yearly cap. */
async function eligibleInvested(userId: string, fiscalYear: string, options: InvestmentOption[]) {
  const rows = await prisma.investment.findMany({ where: { userId, fiscalYear }, orderBy: { madeOn: "asc" } });
  const byOption = new Map<string, Paisa>();
  for (const r of rows) byOption.set(r.optionKey, (byOption.get(r.optionKey) ?? 0n) + r.amount);
  let eligible = 0n;
  for (const o of options.filter((x) => x.rebateEligible)) {
    const put = byOption.get(o.key) ?? 0n;
    eligible += o.annualCap !== null && put > o.annualCap ? o.annualCap : put;
  }
  return { rows, byOption, eligible };
}

// ── The planner ──

/** Tax estimate, rebate already earned, the most it could be, what to invest and the deadline. */
export async function planner(userId: string) {
  const y = await activeYear();
  const rules = rulesOf(y);
  const [{ profile, estimated }, options] = await Promise.all([profileFor(userId, y), prisma.investmentOption.findMany({ orderBy: { sortOrder: "asc" } })]);
  const inv = await eligibleInvested(userId, y.label, options);
  const inputs: TaxInputs = {
    grossSalary: profile.grossSalary, festivalBonus: profile.festivalBonus, businessIncome: profile.businessIncome, freelanceIncome: profile.freelanceIncome,
    otherIncome: profile.otherIncome, taxPaid: profile.taxPaid, freelanceClaim: profile.freelanceClaim, category: profile.category, location: profile.location,
  };
  const tax = computeTax(inputs, rules, inv.eligible);
  const needed = tax.investForBest > inv.eligible ? tax.investForBest - inv.eligible : 0n;
  const risk = (profile.riskProfile as RiskProfile | null) ?? "CONSERVATIVE";
  const room = options.filter((o) => o.rebateEligible).map((o) => {
    const put = inv.byOption.get(o.key) ?? 0n;
    return { key: o.key, name: o.name, room: o.annualCap === null ? null : o.annualCap > put ? o.annualCap - put : 0n };
  });
  const what = whatToInvest(needed, risk, room);
  const t = today();
  const daysLeft = Math.max(0, daysBetween(t, y.endsOn));
  const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
  const extraRebate = tax.bestRebate > tax.rebate ? tax.bestRebate - tax.rebate : 0n;
  const perMonth = ceilTo(needed / BigInt(monthsLeft), 10_000n); // spread over the months left, rounded up to ৳100

  return {
    fiscalYear: y.label, estimated,
    // Today is past the year the admin set up: the numbers use the older rules until the new year is added.
    staleYear: y.stale ? `The ${fiscalYearOf(t)} tax rules have not been added yet, so this uses the ${y.label} rules.` : null,
    freelanceExemptAvailable: y.freelanceExempt,
    profile: {
      grossSalary: toTaka(profile.grossSalary), festivalBonus: toTaka(profile.festivalBonus), businessIncome: toTaka(profile.businessIncome), otherIncome: toTaka(profile.otherIncome),
      freelanceIncome: toTaka(profile.freelanceIncome), taxPaid: toTaka(profile.taxPaid), freelanceClaim: profile.freelanceClaim,
      grossSalaryText: formatBDT(profile.grossSalary), festivalBonusText: formatBDT(profile.festivalBonus), businessIncomeText: formatBDT(profile.businessIncome), otherIncomeText: formatBDT(profile.otherIncome),
      freelanceIncomeText: formatBDT(profile.freelanceIncome), taxPaidText: formatBDT(profile.taxPaid),
      category: profile.category, categoryLabel: CATEGORY_LABEL[profile.category], location: profile.location, locationLabel: LOCATION_LABEL[profile.location],
      riskProfile: profile.riskProfile, riskText: profile.riskProfile ? PROFILE_TEXT[profile.riskProfile as RiskProfile] : null,
    },
    income: {
      salaryText: formatBDT(tax.salary), exemptionText: formatBDT(tax.exemption),
      businessText: formatBDT(profile.businessIncome), hasBusiness: profile.businessIncome > 0n,
      freelanceText: formatBDT(profile.freelanceIncome), hasFreelance: profile.freelanceIncome > 0n,
      freelanceExempt: toTaka(tax.freelanceExempt), freelanceExemptText: formatBDT(tax.freelanceExempt),
      otherText: formatBDT(profile.otherIncome), hasOther: profile.otherIncome > 0n, taxable: toTaka(tax.taxable), taxableText: formatBDT(tax.taxable), taxFreeText: formatBDT(tax.taxFree),
    },
    slabs: tax.slabs.map((s) => ({ label: s.label, portionText: formatBDT(s.portion), ratePct: s.ratePct, taxText: formatBDT(s.tax) })),
    grossText: formatBDT(tax.gross), gross: toTaka(tax.gross),
    minimumText: formatBDT(tax.minimum),
    invested: toTaka(inv.eligible), investedText: formatBDT(inv.eligible),
    rebate: toTaka(tax.rebate), rebateText: formatBDT(tax.rebate),
    payable: toTaka(tax.payable), payableText: formatBDT(tax.payable),
    paid: toTaka(tax.paid), paidText: formatBDT(tax.paid),
    due: toTaka(tax.due), dueText: formatBDT(tax.due),
    refund: toTaka(tax.refund), refundText: formatBDT(tax.refund),
    bestRebate: toTaka(tax.bestRebate), bestRebateText: formatBDT(tax.bestRebate),
    investForBestText: formatBDT(tax.investForBest),
    needed: toTaka(needed), neededText: formatBDT(needed),
    rebatePercent: tax.bestRebate > 0n ? Math.min(100, percent(tax.rebate, tax.bestRebate)) : 100,
    rule: `Rebate = the lowest of ${y.rebateIncomePct}% of taxable income, ${y.rebateInvestPct}% of eligible investment or ${formatBDT(y.rebateCap)}.`,
    deadline: {
      on: ymd(y.endsOn), label: fmtLong(y.endsOn), daysLeft,
      monthlyText: formatBDT(perMonth),
      text: needed > 0n
        ? `Invest ${formatBDT(needed)} more by ${fmtDay(y.endsOn)} ${y.endsOn.getUTCFullYear()} (about ${formatBDT(perMonth)} a month) to save ${formatBDT(extraRebate)} more in tax.`
        : "You have already invested enough for the full rebate this year.",
    },
    whatToInvest: {
      profile: risk,
      plan: what.plan.map((p) => ({ key: p.key, name: p.name, amount: toTaka(p.amount), amountText: formatBDT(p.amount) })),
      uncoveredText: what.uncovered > 0n ? formatBDT(what.uncovered) : null,
    },
    investments: inv.rows.map((r) => ({
      id: r.id, optionKey: r.optionKey, option: options.find((o) => o.key === r.optionKey)?.name ?? r.optionKey,
      amountText: formatBDT(r.amount), label: fmtDay(r.madeOn), note: r.note, goalId: r.goalId,
    })),
    options: options.map((o) => ({ key: o.key, name: o.name, rebateEligible: o.rebateEligible, capText: o.annualCap ? formatBDT(o.annualCap) : "No own cap" })),
    categories: Object.entries(CATEGORY_LABEL).map(([key, label]) => ({ key, label })),
    locations: Object.entries(LOCATION_LABEL).map(([key, label]) => ({ key, label })),
    quiz: QUIZ,
  };
}

/** Save the income and taxpayer details for this fiscal year. */
export async function saveProfile(userId: string, input: {
  grossSalary: Paisa; festivalBonus: Paisa; businessIncome: Paisa; freelanceIncome: Paisa; otherIncome: Paisa; taxPaid: Paisa; freelanceClaim: boolean; category: string; location: string;
}) {
  const y = await activeYear();
  await prisma.taxProfile.upsert({
    where: { userId_fiscalYear: { userId, fiscalYear: y.label } },
    create: { userId, fiscalYear: y.label, ...input },
    update: input,
  });
  return planner(userId);
}

/** Five quiz answers → Conservative, Balanced or Growth (stored on this year's profile). */
export async function saveRiskQuiz(userId: string, answers: number[]) {
  const y = await activeYear();
  const profile = riskProfile(answers);
  const { profile: current } = await profileFor(userId, y);
  const base = { grossSalary: current.grossSalary, festivalBonus: current.festivalBonus, businessIncome: current.businessIncome, otherIncome: current.otherIncome, category: current.category, location: current.location };
  await prisma.taxProfile.upsert({
    where: { userId_fiscalYear: { userId, fiscalYear: y.label } },
    create: { userId, fiscalYear: y.label, ...base, riskProfile: profile, riskAnswers: answers },
    update: { riskProfile: profile, riskAnswers: answers },
  });
  return { profile, text: PROFILE_TEXT[profile], score: answers.reduce((a, b) => a + b, 0) };
}

/** Mark an investment as made. Against a goal, the money also counts as a goal contribution (it leaves the wallet). */
export async function addInvestment(userId: string, input: { optionKey: string; amount: Paisa; madeOn?: string; providerId?: string; goalId?: string; walletId?: string; note?: string }) {
  const option = await prisma.investmentOption.findUnique({ where: { key: input.optionKey } });
  if (!option) throw notFound("Investment option");
  const madeOn = input.madeOn ? parseYmd(input.madeOn) : today();
  if (input.goalId) {
    if (!input.walletId) throw new ApiError(400, "Pick the wallet the money comes from to count it towards the goal");
    await goals.contribute(userId, input.goalId, { amount: input.amount, walletId: input.walletId, note: `${option.name} investment` });
  }
  const row = await prisma.investment.create({
    data: { userId, fiscalYear: fiscalYearOf(madeOn), optionKey: option.key, providerId: input.providerId, amount: input.amount, madeOn, goalId: input.goalId, note: input.note },
  });
  return { id: row.id, planner: await planner(userId) };
}

export async function deleteInvestment(userId: string, id: string) {
  const row = await prisma.investment.findFirst({ where: { id, userId } });
  if (!row) throw notFound("Investment");
  await prisma.investment.delete({ where: { id } });
  return { deleted: id };
}

// ── Grow Your Money & Where to Invest ──

/** Idle versus invested after inflation, matched to each goal's time horizon and the user's risk profile. */
export async function grow(userId: string, input: { monthly?: number; years?: number } = {}) {
  const y = await activeYear();
  const [{ profile }, options, goalList, wallets] = await Promise.all([
    profileFor(userId, y), prisma.investmentOption.findMany({ orderBy: { sortOrder: "asc" } }), goals.progress(userId), tracker.walletTotal(userId),
  ]);
  const risk = (profile.riskProfile as RiskProfile | null) ?? "CONSERVATIVE";
  const info = options.map((o) => ({ key: o.key, name: o.name, risk: o.risk, minYears: o.minYears, maxYears: o.maxYears, growthOnly: o.growthOnly, returnMinBps: o.returnMinBps, returnMaxBps: o.returnMaxBps }));
  const mid = (o: { returnMinBps: number; returnMaxBps: number }) => Math.round((o.returnMinBps + o.returnMaxBps) / 2);

  // The calculator: a monthly amount for some years, idle vs each suitable option.
  const monthly = toPaisa((input.monthly ?? 5000).toFixed(2));
  const years = input.years ?? 3;
  const suitable = suitableOptions(years, risk, info);
  const idle = projection(monthly, years * 12, 0, y.inflationPct);
  const compare = [
    { key: "IDLE", name: "Kept idle (cash / wallet)", returnText: "0%", ...idle },
    ...suitable.map((o) => ({ key: o.key, name: o.name, returnText: `${o.returnMinBps / 100}–${o.returnMaxBps / 100}%`, ...projection(monthly, years * 12, mid(o), y.inflationPct) })),
  ].map((c) => ({ key: c.key, name: c.name, returnText: c.returnText, nominal: toTaka(c.nominal), nominalText: formatBDT(c.nominal), real: toTaka(c.real), realText: formatBDT(c.real), paidInText: formatBDT(c.paidIn) }));

  // Each goal: its horizon and the options that suit it.
  const t = today();
  const perGoal = goalList.map((g) => {
    const months = Math.max(1, (g.targetDate.getUTCFullYear() - t.getUTCFullYear()) * 12 + g.targetDate.getUTCMonth() - t.getUTCMonth());
    const gy = Math.max(0, Math.floor(months / 12));
    const fits = suitableOptions(gy, risk, info);
    const best = fits.sort((a, b) => mid(b) - mid(a))[0];
    const p = best ? projection(g.required, months, mid(best), y.inflationPct) : null;
    const flat = projection(g.required, months, 0, y.inflationPct);
    return {
      id: g.id, name: g.name, years: Math.round((months / 12) * 10) / 10, monthlyText: formatBDT(g.required),
      options: fits.map((o) => o.name),
      best: best ? { name: best.name, nominalText: formatBDT(p!.nominal), realText: formatBDT(p!.real) } : null,
      idleRealText: formatBDT(flat.real),
      note: gy < 3 ? "Under 3 years: keep it safe in an FDR or DPS." : gy >= 5 && risk === "GROWTH" ? "5+ years with a Growth profile: shares or mutual funds can fit." : "3–5 years: Sanchayapatra or bonds suit this horizon.",
    };
  });

  const lossToInflation = wallets.total - BigInt(Math.round(Number(wallets.total) / Math.pow(1 + y.inflationPct / 100, years) / 100)) * 100n;
  return {
    profile: risk, profileText: PROFILE_TEXT[risk], inflationPct: y.inflationPct,
    calculator: { monthly: toTaka(monthly), years, rows: compare },
    goals: perGoal,
    idleWarning: `${formatBDT(wallets.total)} sitting in your wallets loses about ${formatBDT(lossToInflation)} of buying power over ${years} years at ${y.inflationPct}% inflation.`,
    disclaimer: "Estimates for learning, not personal advice. Returns are not guaranteed; a Verified Counsellor can review your situation.",
  };
}

/** Where and how to buy each option (admin-maintained reference data). */
export async function whereToInvest() {
  const options = await prisma.investmentOption.findMany({ orderBy: { sortOrder: "asc" }, include: { providers: { orderBy: { sortOrder: "asc" } } } });
  return options.map((o) => ({
    key: o.key, name: o.name, risk: o.risk, lockIn: o.lockIn, rebateEligible: o.rebateEligible,
    returnText: `${o.returnMinBps / 100}–${o.returnMaxBps / 100}% a year`, capText: o.annualCap ? `Counts up to ${formatBDT(o.annualCap)} a year for the rebate` : null,
    providers: o.providers.map((p) => ({ id: p.id, name: p.name, channel: p.channel, rateText: p.rateText, minAmountText: formatBDT(p.minAmount), lockIn: p.lockIn, documents: p.documents, link: p.link })),
  }));
}

/** Everything the printable tax summary needs. */
export async function report(userId: string) {
  const [p, user] = await Promise.all([planner(userId), prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } })]);
  return { name: user.name, generatedOn: fmtLong(today()), ...p };
}

// ── Admin: tax years, options and providers ──

export async function adminData() {
  const [years, options] = await Promise.all([
    prisma.taxYear.findMany({ orderBy: { label: "desc" } }),
    prisma.investmentOption.findMany({ orderBy: { sortOrder: "asc" }, include: { providers: { orderBy: { sortOrder: "asc" } } } }),
  ]);
  return {
    years: years.map((y) => ({
      id: y.id, label: y.label, active: y.active, startsOn: ymd(y.startsOn), endsOn: ymd(y.endsOn), taxFree: y.taxFree, slabs: y.slabs, minimumTax: y.minimumTax,
      salaryExemptCap: toTaka(y.salaryExemptCap), rebateIncomePct: y.rebateIncomePct, rebateInvestPct: y.rebateInvestPct, rebateCap: toTaka(y.rebateCap), inflationPct: y.inflationPct,
      freelanceExempt: y.freelanceExempt,
    })),
    options: options.map((o) => ({
      key: o.key, name: o.name, rebateEligible: o.rebateEligible, annualCap: o.annualCap === null ? null : toTaka(o.annualCap), returnMinPct: o.returnMinBps / 100, returnMaxPct: o.returnMaxBps / 100,
      risk: o.risk, minYears: o.minYears, maxYears: o.maxYears, lockIn: o.lockIn,
      providers: o.providers.map((p) => ({ id: p.id, name: p.name, channel: p.channel, rateText: p.rateText, minAmount: toTaka(p.minAmount), lockIn: p.lockIn, documents: p.documents, link: p.link })),
    })),
  };
}

/**
 * Add the next fiscal year (after the newest one) as a copy of the newest year's rules, not active yet: the admin
 * updates what the new Finance Act changed, then makes it active. The planner switches to it on 1 July by itself.
 */
export async function createNextTaxYear() {
  const last = await prisma.taxYear.findFirst({ orderBy: { label: "desc" } });
  if (!last) throw new ApiError(400, "Add the first tax year with the seed");
  const start = last.startsOn.getUTCFullYear() + 1;
  const label = `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
  await prisma.taxYear.create({
    data: {
      label, startsOn: new Date(Date.UTC(start, 6, 1)), endsOn: new Date(Date.UTC(start + 1, 5, 30)), active: false, // 1 July – 30 June
      taxFree: last.taxFree as Prisma.InputJsonValue, slabs: last.slabs as Prisma.InputJsonValue, minimumTax: last.minimumTax as Prisma.InputJsonValue,
      salaryExemptCap: last.salaryExemptCap, rebateIncomePct: last.rebateIncomePct, rebateInvestPct: last.rebateInvestPct, rebateCap: last.rebateCap,
      inflationPct: last.inflationPct, freelanceExempt: false, // the freelance exemption runs to June 2027; the admin turns it on if it is extended
    },
  });
  return adminData();
}

export async function updateTaxYear(id: string, patch: { taxFree?: Record<string, number>; slabs?: Slab[]; minimumTax?: Record<string, number>; salaryExemptCap?: Paisa; rebateIncomePct?: number; rebateInvestPct?: number; rebateCap?: Paisa; inflationPct?: number; freelanceExempt?: boolean; active?: boolean }) {
  if (!(await prisma.taxYear.findUnique({ where: { id } }))) throw notFound("Tax year");
  await prisma.$transaction([
    ...(patch.active ? [prisma.taxYear.updateMany({ data: { active: false } })] : []), // one active year at a time
    prisma.taxYear.update({ where: { id }, data: patch }),
  ]);
  return adminData();
}

export async function updateOption(key: string, patch: { name?: string; annualCap?: Paisa | null; returnMinPct?: number; returnMaxPct?: number; lockIn?: string }) {
  if (!(await prisma.investmentOption.findUnique({ where: { key } }))) throw notFound("Investment option");
  await prisma.investmentOption.update({
    where: { key },
    data: {
      name: patch.name, annualCap: patch.annualCap, lockIn: patch.lockIn,
      returnMinBps: patch.returnMinPct === undefined ? undefined : Math.round(patch.returnMinPct * 100),
      returnMaxBps: patch.returnMaxPct === undefined ? undefined : Math.round(patch.returnMaxPct * 100),
    },
  });
  return adminData();
}

export async function createProvider(input: { optionKey: string; name: string; channel: string; rateText: string; minAmount: Paisa; lockIn: string; documents: string[]; link?: string }) {
  if (!(await prisma.investmentOption.findUnique({ where: { key: input.optionKey } }))) throw notFound("Investment option");
  const count = await prisma.investmentProvider.count({ where: { optionKey: input.optionKey } });
  await prisma.investmentProvider.create({ data: { ...input, sortOrder: count } });
  return adminData();
}

export async function updateProvider(id: string, patch: Partial<{ name: string; channel: string; rateText: string; minAmount: Paisa; lockIn: string; documents: string[]; link: string }>) {
  if (!(await prisma.investmentProvider.findUnique({ where: { id } }))) throw notFound("Provider");
  await prisma.investmentProvider.update({ where: { id }, data: patch });
  return adminData();
}

export async function deleteProvider(id: string) {
  if (!(await prisma.investmentProvider.findUnique({ where: { id } }))) throw notFound("Provider");
  await prisma.investmentProvider.delete({ where: { id } });
  return adminData();
}

/** Fiscal-year label and days to the deadline (dashboard, insights). */
export async function deadlineInfo(userId: string) {
  const p = await planner(userId).catch(() => null);
  if (!p) return null;
  return { fiscalYear: p.fiscalYear, daysLeft: p.deadline.daysLeft, neededText: p.neededText, needed: p.needed, extraRebateText: formatBDT(toPaisa(Math.max(0, p.bestRebate - p.rebate).toFixed(2))), label: p.deadline.label };
}

