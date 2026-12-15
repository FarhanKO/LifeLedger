// Member 3 · Taufiqur — Emergency Fund & Cash-Runway Analyzer + Financial Resilience Score.
// The user's situation comes from the latest assessment (onboarding) and the money from the tracker.
// The fund = opening balance + every "Emergency fund" entry in the tracker. The target is suggested from the
// assessment (months × essentials); the user may set their own target and how many months to reach it in.
import { ApiError } from "@/server/core/http";
import { formatBDT, percent, toTaka, type Paisa } from "@/server/core/money";
import { addDays, addMonths, fmtMonth, monthKey, today } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import * as debt from "@/server/modules/debt/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import {
  BANDS, balancePath, bestAction, explain as explainText, monthlyToClose, monthsToTarget, outOfCashLabel, resilience,
  runwayMonths, targetMonths, type IncomeKind, type ScoreInput,
} from "./rules";

/** The tracker category that moves money into the fund. */
export const FUND_CATEGORY = "Emergency fund";

/** Everything the analyzer needs, collected from the other modules. */
async function inputs(userId: string) {
  const plan = await onboarding.planningInputs(userId);
  if (!plan) throw new ApiError(404, "Finish your financial assessment first — the target is built from it");
  const profile = await prisma.emergencyFundProfile.upsert({ where: { userId }, create: { userId }, update: {} });
  const [contributed, wallets, savedLast30, formal] = await Promise.all([
    tracker.categoryTotal(userId, FUND_CATEGORY),
    tracker.walletTotal(userId),
    // Savings rate = what went to savings and goals in the last 30 days.
    tracker.bucketTotal(userId, ["SAVINGS", "GOALS"], addDays(today(), -29), addDays(today(), 1)),
    debt.monthlyInstallments(userId),
  ]);
  const saved = profile.openingBalance + contributed;
  const months = targetMonths(plan.dependents, plan.irregular);
  const suggested = plan.essentials * BigInt(months.total);
  const target = profile.customTarget ?? suggested; // the user's own target wins over the suggested one
  const gap = target > saved ? target - saved : 0n;
  return {
    plan, profile, months, suggested, target, saved, gap,
    monthlyNeeded: monthlyToClose(gap, profile.planMonths),
    wallets: wallets.total,
    liquid: wallets.total + saved, // liquid savings = wallets + the fund
    monthlySaving: savedLast30,
    // Debt-to-income: the Debt Manager's live installments once the user tracks debts there, else the assessment's EMIs.
    emis: formal.count > 0 ? formal.total : plan.emis,
  };
}

type Inputs = Awaited<ReturnType<typeof inputs>>;

function scoreInput(x: Inputs): ScoreInput {
  const kind: IncomeKind = x.plan.incomeType === "SALARY" ? "SALARY" : (x.plan.incomeType as IncomeKind);
  return {
    liquid: x.liquid, committed: x.plan.committed, targetMonths: x.months.total, monthlySaving: x.monthlySaving,
    baselineIncome: x.plan.safeBaseline, monthlyDebt: x.emis, incomeKind: kind,
  };
}

/** Target, progress, gap, the monthly saving that closes it in 12 months, and where each input came from. */
export async function overview(userId: string) {
  const x = await inputs(userId);
  const toGo = monthsToTarget(x.gap, x.monthlyNeeded);
  return {
    target: toTaka(x.target), targetText: formatBDT(x.target),
    suggested: toTaka(x.suggested), suggestedText: formatBDT(x.suggested),
    ownTarget: x.profile.customTarget !== null, // true when the user set the target themselves
    planMonths: x.profile.planMonths,
    months: x.months,
    formula: `${x.months.base} months base + ${x.months.forDependents} for dependents + ${x.months.forIrregular} for irregular income = ${x.months.total} months × ${formatBDT(x.plan.essentials)}`,
    essentialsText: formatBDT(x.plan.essentials),
    dependents: x.plan.dependents,
    irregular: x.plan.irregular,
    saved: toTaka(x.saved), savedText: formatBDT(x.saved), savedPercent: Math.min(100, percent(x.saved, x.target)),
    openingBalance: toTaka(x.profile.openingBalance),
    gap: toTaka(x.gap), gapText: formatBDT(x.gap),
    monthlyNeeded: toTaka(x.monthlyNeeded), monthlyNeededText: formatBDT(x.monthlyNeeded),
    readyBy: toGo === null ? "—" : toGo === 0 ? "Ready now" : fmtMonth(addMonths(today(), toGo, 1)).replace(/^(\w{3})\w*/, "$1"),
    liquid: toTaka(x.liquid), liquidText: formatBDT(x.liquid),
    sources: {
      assessment: `Assessment v${x.plan.version} · ${x.plan.lifeStage}`,
      wallets: formatBDT(x.wallets),
      monthlySaving: formatBDT(x.monthlySaving),
    },
  };
}

/** Used by Nafis's budget trade-off: the gap and the monthly saving already planned for it. */
export async function gap(userId: string): Promise<{ gap: Paisa; monthlyNeeded: Paisa }> {
  const x = await inputs(userId);
  return { gap: x.gap, monthlyNeeded: x.monthlyNeeded };
}

/** Money already in the fund before the user started tracking (the only number typed in by hand). */
export async function setOpeningBalance(userId: string, openingBalance: Paisa) {
  await inputs(userId); // makes sure the assessment exists
  await prisma.emergencyFundProfile.update({ where: { userId }, data: { openingBalance } });
  return overview(userId);
}

/**
 * The user's own plan: a target amount (null = go back to the suggested one) and how many months to reach it in.
 * The monthly saving needed and "ready by" follow from these.
 */
export async function setPlan(userId: string, input: { customTarget: Paisa | null; planMonths: number }) {
  await inputs(userId);
  await prisma.emergencyFundProfile.update({ where: { userId }, data: { customTarget: input.customTarget, planMonths: input.planMonths } });
  return overview(userId);
}

/** "Add to fund": the money leaves a wallet and is recorded in the tracker (Savings bucket), which grows the fund. */
export async function contribute(userId: string, amount: Paisa, walletId: string) {
  await inputs(userId);
  const category = await tracker.categoryByName(FUND_CATEGORY);
  const recorded = await tracker.recordTransaction(
    userId,
    { type: "EXPENSE", amount, walletId, description: "Emergency fund top-up", categoryId: category.id, bucket: "SAVINGS" },
    { learn: false },
  );
  return { fund: await overview(userId), transaction: recorded.transaction, wallet: recorded.wallet };
}

/** "Set up auto-transfer": a monthly tracker rule into the fund (posted by the recurring cron job). */
export async function autoTransfer(userId: string, input: { amount: Paisa; walletId: string; dayOfMonth: number }) {
  await inputs(userId);
  const category = await tracker.categoryByName(FUND_CATEGORY);
  const rule = await tracker.createRecurring(userId, { type: "EXPENSE", amount: input.amount, walletId: input.walletId, categoryId: category.id, description: "Emergency fund auto-transfer", dayOfMonth: input.dayOfMonth });
  return { rule, message: `${formatBDT(input.amount)} will move to your emergency fund ${rule.schedule.toLowerCase()} (next on ${rule.nextRun}).` };
}

/** Cash runway if income stops, falls 50%, or continues — with a 13-month balance path for the chart. */
export async function runway(userId: string) {
  const x = await inputs(userId);
  const committed = x.plan.committed;
  const income = x.plan.safeBaseline;
  const scenarios = [
    { key: "stops", label: "Income stops", shortfall: committed },
    { key: "half", label: "Income falls 50%", shortfall: committed - income / 2n },
    { key: "continues", label: "Income continues", shortfall: committed - income },
  ].map((s) => {
    const months = runwayMonths(x.liquid, s.shortfall);
    return {
      key: s.key, label: s.label, months,
      headline: months === null ? "No shortfall" : `${months} months`,
      sub: s.shortfall > 0n ? `Shortfall ${formatBDT(s.shortfall)} / month` : `Surplus ${formatBDT(-s.shortfall)} / month`,
      shortfall: toTaka(s.shortfall),
      outOfCash: months !== null && months <= 12 ? outOfCashLabel(today(), months) : null,
      path: balancePath(x.liquid, s.shortfall).map((b) => (b === null ? null : toTaka(b))),
    };
  });
  const labels = Array.from({ length: 13 }, (_, m) => fmtMonth(addMonths(today(), m, 1)).slice(0, 3));
  return { liquid: toTaka(x.liquid), liquidText: formatBDT(x.liquid), safeZone: toTaka(x.plan.essentials), labels, scenarios };
}

/** Current Resilience Score, its four weighted parts, change vs last snapshot and the best single action. */
export async function score(userId: string) {
  const x = await inputs(userId);
  const r = resilience(scoreInput(x));
  const last = await prisma.resilienceSnapshot.findFirst({ where: { userId, month: { lt: monthKey(today()) } }, orderBy: { month: "desc" } });
  const best = bestAction(scoreInput(x));
  const runwayNow = runwayMonths(x.liquid, x.plan.committed);
  const runwayGain = best.runway !== null && runwayNow !== null ? Math.round((best.runway - runwayNow) * 10) / 10 : null;
  return {
    score: r.score, band: r.band, bands: BANDS, components: r.components,
    change: last ? r.score - last.score : null,
    lastMonth: last?.month ?? null,
    nextSnapshot: `1 ${fmtMonth(addMonths(today(), 1, 1)).slice(0, 3)}`,
    bestAction: {
      key: best.key,
      text: `${best.action}${runwayGain && runwayGain > 0 ? ` → runway +${runwayGain} months` : ""} → score ${best.gain >= 0 ? "+" : ""}${best.gain} (to ${best.score}).`,
      gain: best.gain,
      options: best.options,
    },
  };
}

/** Plain-language "Explain this" text from the same numbers (template; labelled Educational on screen). */
export async function explain(userId: string) {
  const x = await inputs(userId);
  const r = resilience(scoreInput(x));
  return {
    label: "Educational",
    text: explainText({
      months: x.months, essentials: x.plan.essentials, target: x.target, saved: x.saved, gap: x.gap, monthlyNeeded: x.monthlyNeeded,
      runwayStops: runwayMonths(x.liquid, x.plan.committed), score: r.score, band: r.band.name,
    }),
    source: "Template text from LifeLedger's own rules — no AI was used for these numbers.",
  };
}

/** Lets Taufiqur's shock simulator score a "what if" (same rules, different inputs). */
export async function scoreWith(userId: string, override: Partial<ScoreInput>) {
  const x = await inputs(userId);
  return resilience({ ...scoreInput(x), ...override });
}

/** Store this month's score (run monthly by the cron job; one snapshot per month). */
export async function saveSnapshot(userId: string, month = monthKey(today())) {
  const x = await inputs(userId);
  const r = resilience(scoreInput(x));
  const x10 = (k: string) => Math.round(r.components.find((c) => c.key === k)!.points * 10);
  const data = { score: r.score, runwayX10: x10("runway"), savingsX10: x10("savings"), dtiX10: x10("dti"), stabilityX10: x10("stability") };
  const row = await prisma.resilienceSnapshot.upsert({ where: { userId_month: { userId, month } }, create: { userId, month, ...data }, update: data });
  return { month: row.month, score: row.score, band: r.band.name };
}

/** Monthly job: snapshot every user who has an assessment. */
export async function snapshotAll(month = monthKey(today())) {
  const users = await prisma.assessmentSnapshot.findMany({ distinct: ["userId"], select: { userId: true } });
  const saved = [];
  for (const u of users) saved.push({ userId: u.userId, ...(await saveSnapshot(u.userId, month)) });
  return { month, snapshots: saved.length, saved };
}

export async function history(userId: string) {
  const rows = await prisma.resilienceSnapshot.findMany({ where: { userId }, orderBy: { month: "asc" } });
  return rows.map((r) => ({
    month: r.month,
    label: new Date(`${r.month}-01T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }),
    score: r.score,
    points: { runway: r.runwayX10 / 10, savings: r.savingsX10 / 10, dti: r.dtiX10 / 10, stability: r.stabilityX10 / 10 },
  }));
}

/** Raw numbers for the shock simulator. */
export async function simulationBase(userId: string) {
  const x = await inputs(userId);
  return {
    liquid: x.liquid, committed: x.plan.committed, baseline: x.plan.safeBaseline, essentials: x.plan.essentials,
    monthlySaving: x.monthlySaving, score: resilience(scoreInput(x)).score,
  };
}

/** Debt-to-income in % (EMIs / safe income), for Smart Match. */
export async function riskSignals(userId: string) {
  const x = await inputs(userId);
  const income = x.plan.safeBaseline;
  return {
    dtiPercent: income > 0n ? percent(x.emis, income) : 0,
    fundPercent: Math.min(100, percent(x.saved, x.target)),
    irregular: x.plan.irregular,
    dependents: x.plan.dependents,
  };
}

/** For the shock simulator's goal impact: what is in the fund and the monthly saving that refills it. */
export async function fundStatus(userId: string): Promise<{ saved: Paisa; monthlyNeeded: Paisa }> {
  const x = await inputs(userId);
  return { saved: x.saved, monthlyNeeded: x.monthlyNeeded };
}
