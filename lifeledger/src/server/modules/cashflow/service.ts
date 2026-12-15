// Member 1 · Farhan — Cash-Flow Analysis & Financial Health Dashboard.
// Everything is read from the tracker (the hub): income by source, spending by bucket and category,
// month-by-month trends, spending patterns, an end-of-month forecast and the health indicators.
import type { Bucket } from "@/generated/prisma/client";
import { formatBDT, percent, sumPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addDays, addMonths, daysBetween, daysInMonth, fmtMonth, monthKey, monthRange, today, ymd } from "@/server/core/time";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { byCategory, bySource, categorySpikes, forecastClosing, healthIndicators, incomePatterns, incomeStability, paydayPattern, periodTotals, weekendPattern, type FlowRow } from "./rules";

export type Period = "month" | "quarter" | "half";
const PERIOD_MONTHS: Record<Period, number> = { month: 1, quarter: 3, half: 6 };

const BUCKETS = [
  { key: "essentials", bucket: "ESSENTIALS", label: "Essentials", tone: "blue" },
  { key: "discretionary", bucket: "DISCRETIONARY", label: "Discretionary", tone: "amber" },
  { key: "debt", bucket: "DEBT", label: "Debt", tone: "red" },
  { key: "savings", bucket: "SAVINGS", label: "Savings", tone: "green" },
  { key: "goals", bucket: "GOALS", label: "Goals", tone: "violet" },
] as const;

/** Every day from `from` up to (not including) `to`. */
function daysOf(from: Date, to: Date) {
  return Array.from({ length: Math.max(0, daysBetween(from, to)) }, (_, i) => addDays(from, i));
}

/** The months in a period ending with `month` (inclusive), oldest first. */
function periodRange(month: string, period: Period) {
  const end = monthRange(month).end;
  const start = addMonths(monthRange(month).start, -(PERIOD_MONTHS[period] - 1), 1);
  return { start, end };
}

function totalsDto(t: ReturnType<typeof periodTotals>) {
  const money = (p: Paisa) => ({ amount: toTaka(p), text: formatBDT(p) });
  return {
    income: money(t.income), otherInflows: money(t.otherInflows), lent: money(t.lent),
    surplus: { ...money(t.surplus), positive: t.surplus >= 0n },
    leftOver: { ...money(t.leftOver), positive: t.leftOver >= 0n },
    spent: money(t.essentials + t.discretionary + t.debt),
    saved: money(t.savings + t.goals),
    buckets: BUCKETS.map((b) => ({ ...b, amount: toTaka(t[b.key]), text: formatBDT(t[b.key]), percent: percent(t[b.key], t.income) })),
  };
}

/** Income vs spending for a month, a quarter or six months, with the money-flow breakdown and the previous period for comparison. */
export async function analysis(userId: string, month = monthKey(today()), period: Period = "month") {
  const { start, end } = periodRange(month, period);
  const prevMonth = monthKey(addMonths(start, -1, 1));
  const prev = periodRange(prevMonth, period);
  // A month still in progress is compared with the same days of the month before (1–9 Nov vs 1–9 Oct).
  const inProgress = period === "month" && month === monthKey(today());
  const prevEnd = inProgress ? addMonths(addDays(today(), 1), -1) : prev.end;
  const [rows, prevRows] = await Promise.all([tracker.flowRows(userId, start, end), tracker.flowRows(userId, prev.start, prevEnd)]);
  const t = periodTotals(rows);
  const p = periodTotals(prevRows);
  const change = (now: Paisa, before: Paisa) => (before > 0n ? percent(now - before, before) : null);
  const label = period === "month" ? fmtMonth(start) : `${fmtMonth(start).slice(0, 3)} – ${fmtMonth(addMonths(end, -1, 1))}`;
  return {
    month, period, label,
    compareLabel: inProgress ? `vs 1–${today().getUTCDate()} ${fmtMonth(prev.start).slice(0, 3)}` : "vs before",
    prev: monthKey(addMonths(monthRange(month).start, -1, 1)),
    next: month < monthKey(today()) ? monthKey(addMonths(monthRange(month).start, 1, 1)) : null,
    totals: totalsDto(t),
    vsPrevious: {
      incomePct: change(t.income, p.income),
      spentPct: change(t.essentials + t.discretionary + t.debt, p.essentials + p.discretionary + p.debt),
      surplusText: formatBDT(t.surplus - p.surplus, { sign: true }),
      leftOverText: formatBDT(t.leftOver - p.leftOver, { sign: true }),
    },
    // Money flow: sources on the left, buckets on the right (the UI draws the bars between them).
    flow: {
      sources: bySource(rows).map((s) => ({ name: s.source, amount: toTaka(s.amount), text: formatBDT(s.amount), percent: percent(s.amount, t.income) })),
      outflows: [
        ...BUCKETS.map((b) => ({ name: b.label, tone: b.tone, amount: toTaka(t[b.key]), text: formatBDT(t[b.key]) })),
        { name: "Left over", tone: "neutral", amount: toTaka(t.leftOver > 0n ? t.leftOver : 0n), text: formatBDT(t.leftOver > 0n ? t.leftOver : 0n) },
      ].filter((o) => o.amount > 0),
    },
    categories: byCategory(rows).slice(0, 10).map((c) => ({ name: c.category, bucket: c.bucket, amount: toTaka(c.amount), text: formatBDT(c.amount), percent: percent(c.amount, t.income) })),
    note: t.otherInflows > 0n || t.lent > 0n
      ? `Borrowed money and repayments you received (${formatBDT(t.otherInflows)}) are not counted as income; money you lent (${formatBDT(t.lent)}) is a receivable, not spending.`
      : null,
  };
}

/** Month-by-month income, spending, saving and surplus (the trend chart). */
export async function trend(userId: string, months = 6) {
  const first = addMonths(monthRange(monthKey(today())).start, -(months - 1), 1);
  const rows = await tracker.flowRows(userId, first, monthRange(monthKey(today())).end);
  return Array.from({ length: months }, (_, i) => {
    const s = addMonths(first, i, 1);
    const e = addMonths(s, 1, 1);
    const t = periodTotals(rows.filter((r) => r.day >= s && r.day < e));
    return {
      month: monthKey(s), label: fmtMonth(s).slice(0, 3),
      income: toTaka(t.income), spent: toTaka(t.essentials + t.discretionary + t.debt), saved: toTaka(t.savings + t.goals), surplus: toTaka(t.surplus),
    };
  });
}

/**
 * Month-by-month history for "Explain this" (oldest first; the last month is this month so far). Each month has its
 * full total and its total up to today's day of the month, so this month can be compared fairly with earlier ones.
 * `category` = one spending category instead of total spending and income.
 */
export async function monthlyHistory(userId: string, months = 7, category?: string) {
  const t = today();
  const first = addMonths(monthRange(monthKey(t)).start, -(months - 1), 1);
  const rows = (await tracker.flowRows(userId, first, addDays(t, 1))) as FlowRow[];
  const dayOfMonth = t.getUTCDate();
  const spentOf = (rs: FlowRow[]) => {
    if (category) return sumPaisa(rs.filter((r) => r.type === "EXPENSE" && r.category === category).map((r) => r.amount));
    const p = periodTotals(rs);
    return p.essentials + p.discretionary + p.debt; // same "spent" as the trend chart
  };
  return Array.from({ length: months }, (_, i) => {
    const s = addMonths(first, i, 1);
    const inMonth = rows.filter((r) => r.day >= s && r.day < addMonths(s, 1, 1));
    const toDate = inMonth.filter((r) => r.day.getUTCDate() <= dayOfMonth);
    const p = periodTotals(inMonth);
    return {
      month: monthKey(s), label: fmtMonth(s).slice(0, 3), spent: spentOf(inMonth), spentToDate: spentOf(toDate), income: p.income, incomeToDate: periodTotals(toDate).income,
      essentials: p.essentials, discretionary: p.discretionary, debt: p.debt, // the buckets (the ML peer comparison uses them)
    };
  });
}

/** Spending patterns: weekend and payday spikes, categories above their 3-month average, and income stability. */
export async function patterns(userId: string) {
  const t = today();
  const thisMonth = monthRange(monthKey(t));
  const since = addDays(t, -59);
  const [recent, history] = await Promise.all([
    tracker.flowRows(userId, since, addDays(t, 1)),
    tracker.flowRows(userId, addMonths(thisMonth.start, -6, 1), thisMonth.start),
  ]);
  const days = daysOf(since, addDays(t, 1));
  const weekend = weekendPattern(recent as FlowRow[], days);
  const payday = paydayPattern(recent as FlowRow[], days);

  // This month so far vs the previous three months' full totals per category. Only needs and wants:
  // putting more into savings or a goal is never "overspending".
  const spendBuckets: Bucket[] = ["ESSENTIALS", "DISCRETIONARY"];
  const current = await tracker.spendingByCategory(userId, thisMonth.start, addDays(t, 1), spendBuckets);
  const lastThree = await Promise.all([1, 2, 3].map((n) => tracker.spendingByCategory(userId, addMonths(thisMonth.start, -n, 1), addMonths(thisMonth.start, -n + 1, 1), spendBuckets)));
  const spikes = categorySpikes(current, lastThree).slice(0, 3);

  const monthlyIncome = Array.from({ length: 6 }, (_, i) => {
    const s = addMonths(thisMonth.start, -6 + i, 1);
    const e = addMonths(s, 1, 1);
    return periodTotals(history.filter((r) => r.day >= s && r.day < e) as FlowRow[]).income;
  });
  const stability = incomeStability(monthlyIncome);
  const plan = await onboarding.planningInputs(userId);

  const items = [];
  if (weekend?.flagged) items.push({ key: "weekend", tone: "amber", title: "Weekend spending", text: `Fridays and Saturdays cost you ${weekend.ratio}× a weekday on eating out, shopping and fun (${formatBDT(weekend.weekendAvg)} vs ${formatBDT(weekend.weekdayAvg)} a day).` });
  if (payday?.flagged) items.push({ key: "payday", tone: "amber", title: "Payday spike", text: `Discretionary spending runs ${payday.ratio}× higher in the three days after money comes in.` });
  for (const s of spikes) items.push({ key: `spike-${s.category}`, tone: "red", title: `${s.category} is up ${s.abovePct}%`, text: `${formatBDT(s.now)} so far this month vs a ${formatBDT(s.avg)} monthly average.` });
  if (!items.length) items.push({ key: "calm", tone: "green", title: "No unusual patterns", text: "Your spending is steady across the week and against your 3-month averages." });

  return {
    items,
    spikes, // raw amounts (paisa) for the insights engine
    // About 8 Fridays and Saturdays a month: the extra a month of weekend overspending costs.
    weekendExtraMonthly: weekend?.flagged ? (weekend.weekendAvg - weekend.weekdayAvg) * 8n : 0n,
    weekend: weekend && { ratio: weekend.ratio, flagged: weekend.flagged, weekendAvgText: formatBDT(weekend.weekendAvg), weekdayAvgText: formatBDT(weekend.weekdayAvg) },
    payday,
    stability: {
      ...stability,
      irregular: plan?.irregular ?? false,
      safeBaselineText: plan ? formatBDT(plan.safeBaseline) : null,
      months: monthlyIncome.map((m, i) => ({ label: fmtMonth(addMonths(thisMonth.start, -6 + i, 1)).slice(0, 3), income: toTaka(m) })),
      text: stability.cvPercent === null
        ? "Not enough income history yet."
        : `Your monthly income varies by ${stability.cvPercent}% around its average (${stability.label.toLowerCase()}).${plan?.irregular ? ` Plans use your safe baseline of ${formatBDT(plan.safeBaseline)}.` : ""}`,
    },
  };
}

/**
 * The Income page: up to 12 complete months of the user's own income (from the first month they tracked anything),
 * the patterns in it and the tips that follow from them (rules.incomePatterns). This month is shown but not used
 * for the averages, because it is not over yet.
 */
export async function incomeAnalysis(userId: string) {
  const t = today();
  const thisMonth = monthRange(monthKey(t));
  const first = addMonths(thisMonth.start, -12, 1);
  const [rows, plan] = await Promise.all([tracker.flowRows(userId, first, addDays(t, 1)), onboarding.planningInputs(userId)]);
  const months = Array.from({ length: 13 }, (_, i) => {
    const s = addMonths(first, i, 1);
    const inMonth = (rows as FlowRow[]).filter((r) => r.day >= s && r.day < addMonths(s, 1, 1));
    return { month: monthKey(s), label: fmtMonth(s).slice(0, 3), rows: inMonth, income: periodTotals(inMonth).income, tracked: inMonth.length > 0 };
  });
  const start = months.findIndex((m) => m.tracked);
  const tracked = start === -1 ? [] : months.slice(start); // the last one is this month
  const complete = tracked.slice(0, -1);
  const p = incomePatterns({
    monthly: complete.map((m) => m.income),
    rows: complete.flatMap((m) => m.rows),
    thisMonth: tracked.at(-1)?.income ?? 0n,
    essentials: plan?.essentials ?? 0n,
    safeBaseline: plan?.irregular ? plan.safeBaseline : null,
    irregular: plan?.irregular ?? false,
  });
  return {
    months: tracked.map((m) => ({ month: m.month, label: m.label, income: toTaka(m.income) })),
    completeMonths: p.months,
    averageText: formatBDT(p.average), average: toTaka(p.average),
    lowestText: formatBDT(p.lowest), highestText: formatBDT(p.highest),
    stability: p.stability,
    trendPct: p.trendPct,
    top: p.top,
    arrival: p.arrival,
    safeBaseline: plan ? toTaka(plan.safeBaseline) : null,
    essentials: plan ? toTaka(plan.essentials) : null,
    tips: p.tips,
  };
}

/** End-of-month forecast: wallets now − unpaid bills before month-end − the daily spending pace × days left. */
export async function forecast(userId: string) {
  const t = today();
  const { start, end } = monthRange(monthKey(t));
  const daysGone = daysBetween(start, t) + 1;
  const daysLeft = daysInMonth(start.getUTCFullYear(), start.getUTCMonth()) - daysGone;
  const [wallets, rows, upcoming] = await Promise.all([tracker.walletTotal(userId), tracker.flowRows(userId, start, addDays(t, 1)), bills.upcoming(userId, daysLeft)]);
  // Day-to-day spending = this month's essentials + discretionary that did not come from a bill or a recurring rule.
  const isDayToDay = (r: (typeof rows)[number]) =>
    r.type === "EXPENSE" && (r.bucket === "ESSENTIALS" || r.bucket === "DISCRETIONARY") && (r.source === "MANUAL" || r.source === "IMPORT");
  const variableSpent = sumPaisa(rows.filter(isDayToDay).map((r) => r.amount));
  const billsDue = sumPaisa(upcoming.items.filter((i) => i.dueOn < ymd(end)).map((i) => BigInt(Math.round(i.amount * 100))));
  const f = forecastClosing({ wallets: wallets.total, incomeExpected: 0n, billsDue, variableSpent, daysGone, daysLeft });
  return {
    closing: toTaka(f.closing), closingText: formatBDT(f.closing), negative: f.closing < 0n,
    walletsText: formatBDT(wallets.total), billsDueText: formatBDT(billsDue), paceText: formatBDT(f.pace), spendAheadText: formatBDT(f.spendAhead), daysLeft,
    text: f.closing < 0n
      ? `At ${formatBDT(f.pace)} a day you'd run ${formatBDT(-f.closing)} short before the month ends — unless income arrives.`
      : `If you keep spending ${formatBDT(f.pace)} a day and pay the ${formatBDT(billsDue)} of bills still due, you'll end ${fmtMonth(start).split(" ")[0]} with about ${formatBDT(f.closing)} (before any new income).`,
  };
}

function tone(value: number | null, good: (v: number) => boolean, ok: (v: number) => boolean) {
  if (value === null) return "neutral";
  return good(value) ? "green" : ok(value) ? "amber" : "red";
}

/** Health indicators with targets: savings rate, essentials ratio, debt-to-income, budget adherence, fund and resilience. */
export async function health(userId: string) {
  const month = monthKey(today());
  const { start, end } = monthRange(month);
  const [rows, installments, plan, fund, score, b] = await Promise.all([
    tracker.flowRows(userId, start, end),
    debt.monthlyInstallments(userId),
    onboarding.planningInputs(userId),
    emergency.overview(userId).catch(() => null),
    emergency.score(userId).catch(() => null),
    budget.getBudget(userId, month).catch(() => null),
  ]);
  const t = periodTotals(rows);
  const lines = b ? b.groups.flatMap((g) => g.lines).filter((l) => l.kind === "PLAN" && l.planned > 0) : [];
  const h = healthIndicators({
    income: t.income, essentials: t.essentials, saved: t.savings + t.goals, installments: installments.total,
    safeIncome: plan?.safeBaseline ?? t.income, linesWithin: lines.filter((l) => l.spent <= l.planned).length, lines: lines.length,
  });
  return {
    month, label: fmtMonth(start),
    indicators: [
      { key: "savingsRate", label: "Savings rate", value: h.savingsRate, valueText: `${h.savingsRate}%`, target: "20% or more", tone: tone(h.savingsRate, (v) => v >= 20, (v) => v >= 10), detail: `${formatBDT(t.savings + t.goals)} of ${formatBDT(t.income)} income saved` },
      { key: "essentials", label: "Essentials ratio", value: h.essentialsRatio, valueText: `${h.essentialsRatio}%`, target: "50% or less", tone: tone(h.essentialsRatio, (v) => v <= 50, (v) => v <= 65), detail: `${formatBDT(t.essentials)} on needs` },
      { key: "dti", label: "Debt-to-income", value: h.dti, valueText: `${h.dti}%`, target: "below 20%", tone: tone(h.dti, (v) => v <= 20, (v) => v <= 40), detail: `${formatBDT(installments.total)} installments · formal loans only` },
      { key: "adherence", label: "Budget adherence", value: h.adherence, valueText: h.adherence === null ? "No budget" : `${h.adherence}%`, target: "80% of lines or more", tone: tone(h.adherence, (v) => v >= 80, (v) => v >= 60), detail: b ? `${lines.filter((l) => l.spent <= l.planned).length} of ${lines.length} lines within plan` : "Create a budget to track this" },
      { key: "fund", label: "Emergency fund", value: fund?.savedPercent ?? null, valueText: fund ? `${fund.savedPercent}%` : "—", target: "fully funded", tone: tone(fund?.savedPercent ?? null, (v) => v >= 100, (v) => v >= 50), detail: fund ? `${fund.savedText} of ${fund.targetText}` : "Finish your assessment" },
      { key: "resilience", label: "Resilience score", value: score?.score ?? null, valueText: score ? String(score.score) : "—", target: "70+ (Strong)", tone: tone(score?.score ?? null, (v) => v >= 70, (v) => v >= 50), detail: score ? score.band.name : "Finish your assessment" },
    ],
  };
}
