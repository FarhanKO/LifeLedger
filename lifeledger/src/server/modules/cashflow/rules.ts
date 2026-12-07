// Cash-Flow Analysis & Financial Health maths (Member 1 · Farhan). Pure functions, unit-tested.
// Surplus (FR) = income − essentials − discretionary − debt payments; savings and goals come out of the surplus.
import { percent, roundTo, sumPaisa, type Paisa } from "@/server/core/money";

export type FlowRow = { type: "INCOME" | "EXPENSE"; amount: Paisa; bucket: string | null; category: string; day: Date };

// IOU flows move money but are not earnings or spending: borrowed cash and repayments to me are "other inflows",
// money lent is a receivable. Repayments the user makes still count (Debt bucket), as the requirement says.
export const OTHER_INFLOWS = ["Money borrowed", "IOU repaid to me"];
export const RECEIVABLE = "Money lent";

/** One period's totals: income, each bucket, the FR surplus and what was left after saving. */
export function periodTotals(rows: FlowRow[]) {
  const income = sumPaisa(rows.filter((r) => r.type === "INCOME" && !OTHER_INFLOWS.includes(r.category)).map((r) => r.amount));
  const otherInflows = sumPaisa(rows.filter((r) => r.type === "INCOME" && OTHER_INFLOWS.includes(r.category)).map((r) => r.amount));
  const out = rows.filter((r) => r.type === "EXPENSE");
  const lent = sumPaisa(out.filter((r) => r.category === RECEIVABLE).map((r) => r.amount));
  const bucket = (b: string) => sumPaisa(out.filter((r) => r.bucket === b && r.category !== RECEIVABLE).map((r) => r.amount));
  const essentials = bucket("ESSENTIALS");
  const discretionary = bucket("DISCRETIONARY");
  const debt = bucket("DEBT");
  const savings = bucket("SAVINGS");
  const goals = bucket("GOALS");
  const surplus = income - essentials - discretionary - debt;
  return { income, otherInflows, lent, essentials, discretionary, debt, savings, goals, surplus, leftOver: surplus - savings - goals };
}

/** Spending per category, largest first. */
export function byCategory(rows: FlowRow[]) {
  const map = new Map<string, { amount: Paisa; bucket: string | null }>();
  for (const r of rows.filter((x) => x.type === "EXPENSE" && x.category !== RECEIVABLE)) {
    const cur = map.get(r.category) ?? { amount: 0n, bucket: r.bucket };
    map.set(r.category, { amount: cur.amount + r.amount, bucket: cur.bucket });
  }
  return [...map.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => Number(b.amount - a.amount));
}

/** Income per source category (the left side of the money-flow diagram). */
export function bySource(rows: FlowRow[]) {
  const map = new Map<string, Paisa>();
  for (const r of rows.filter((x) => x.type === "INCOME" && !OTHER_INFLOWS.includes(x.category))) map.set(r.category, (map.get(r.category) ?? 0n) + r.amount);
  return [...map.entries()].map(([source, amount]) => ({ source, amount })).sort((a, b) => Number(b.amount - a.amount));
}

/**
 * Income stability for freelancers: coefficient of variation (standard deviation ÷ average) of monthly income.
 * Below 15% = Stable, below 35% = Variable, otherwise Volatile.
 */
export function incomeStability(monthly: Paisa[]) {
  const values = monthly.map(Number).filter((v) => v > 0);
  if (values.length < 2) return { cvPercent: null, label: "Not enough months" as const };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  const cv = Math.round((sd / mean) * 100);
  return { cvPercent: cv, label: cv < 15 ? ("Stable" as const) : cv < 35 ? ("Variable" as const) : ("Volatile" as const) };
}

/** Weekend overspending: Bangladesh's weekend is Friday and Saturday. Flags when a weekend day costs ≥ 1.5× a weekday. */
export function weekendPattern(rows: FlowRow[], days: Date[]) {
  const spend = (d: Date) => sumPaisa(rows.filter((r) => r.type === "EXPENSE" && r.bucket === "DISCRETIONARY" && r.day.getTime() === d.getTime()).map((r) => r.amount));
  const weekend = days.filter((d) => [5, 6].includes(d.getUTCDay()));
  const weekday = days.filter((d) => ![5, 6].includes(d.getUTCDay()));
  if (!weekend.length || !weekday.length) return null;
  const avg = (ds: Date[]) => Number(sumPaisa(ds.map(spend))) / ds.length;
  const we = avg(weekend);
  const wd = avg(weekday);
  const ratio = wd > 0 ? Math.round((we / wd) * 10) / 10 : we > 0 ? 9.9 : 0;
  return { weekendAvg: BigInt(Math.round(we)), weekdayAvg: BigInt(Math.round(wd)), ratio, flagged: ratio >= 1.5 };
}

/** Payday spike: discretionary spending in the 3 days after money arrives vs an average 3 days. */
export function paydayPattern(rows: FlowRow[], days: Date[]) {
  const paydays = [...new Set(rows.filter((r) => r.type === "INCOME" && !OTHER_INFLOWS.includes(r.category)).map((r) => r.day.getTime()))];
  const disc = rows.filter((r) => r.type === "EXPENSE" && r.bucket === "DISCRETIONARY");
  if (!paydays.length || !days.length) return null;
  const inWindow = (t: number) => paydays.some((p) => t >= p && t < p + 3 * 24 * 3600 * 1000);
  const after = sumPaisa(disc.filter((r) => inWindow(r.day.getTime())).map((r) => r.amount));
  const windowDays = days.filter((d) => inWindow(d.getTime())).length || 1;
  const all = sumPaisa(disc.map((r) => r.amount));
  const perDayAfter = Number(after) / windowDays;
  const perDayAll = Number(all) / days.length;
  const ratio = perDayAll > 0 ? Math.round((perDayAfter / perDayAll) * 10) / 10 : 0;
  return { ratio, flagged: ratio >= 1.5 };
}

/** Categories running more than 50% above their three-month average (ignoring changes under ৳500). */
export function categorySpikes(current: Record<string, Paisa>, history: Record<string, Paisa>[]) {
  return Object.entries(current)
    .map(([category, now]) => {
      const avg = history.length ? roundTo(sumPaisa(history.map((h) => h[category] ?? 0n)) / BigInt(history.length), 100n) : 0n; // whole taka
      return { category, now, avg, abovePct: avg > 0n ? percent(now - avg, avg) : 0 };
    })
    .filter((c) => c.avg > 0n && c.now - c.avg >= 50_000n && c.abovePct > 50)
    .sort((a, b) => b.abovePct - a.abovePct);
}

/**
 * End-of-month forecast: today's wallets + income still expected − unpaid bills before month-end
 * − the day-to-day spending pace (non-bill spending so far ÷ days gone) × days left.
 */
export function forecastClosing(x: { wallets: Paisa; incomeExpected: Paisa; billsDue: Paisa; variableSpent: Paisa; daysGone: number; daysLeft: number }) {
  const pace = x.daysGone > 0 ? roundTo(x.variableSpent / BigInt(x.daysGone), 100n) : 0n; // per day, whole taka
  const spendAhead = pace * BigInt(x.daysLeft);
  return { pace, spendAhead, closing: x.wallets + x.incomeExpected - x.billsDue - spendAhead };
}

/** The health indicators collected on the dashboard (each 0–100% where it is a ratio). */
export function healthIndicators(x: { income: Paisa; essentials: Paisa; saved: Paisa; installments: Paisa; safeIncome: Paisa; linesWithin: number; lines: number }) {
  return {
    savingsRate: percent(x.saved, x.income),
    essentialsRatio: percent(x.essentials, x.income),
    dti: percent(x.installments, x.safeIncome),
    adherence: x.lines ? Math.round((x.linesWithin / x.lines) * 100) : null,
  };
}
