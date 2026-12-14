// Financial Risk Alert detectors (Member 3 · Taufiqur). Pure functions, unit-tested.
// Each detector gets plain numbers and returns an alert draft (or null); the service stores and delivers it.
import { formatBDT, percent, roundTo, type Paisa } from "@/server/core/money";

export type Severity = "INFO" | "WARNING" | "CRITICAL";
export type Draft = { kind: string; severity: Severity; title: string; body: string; link: string; linkLabel: string; key: string };

/**
 * Projected budget overrun versus the plan. Once-a-month lines (rent, bills, EMI, savings) count at the larger of
 * plan and actual (`fixed`); only day-to-day spending (`daily`) is projected: so far ÷ days gone × days in the month.
 */
export function budgetOverrun(x: { planned: Paisa; spent: Paisa; fixed: Paisa; daily: Paisa; dayOfMonth: number; daysInMonth: number; month: string }): Draft | null {
  if (x.planned <= 0n || x.dayOfMonth < 1) return null;
  const projected = roundTo(x.fixed + (x.daily * BigInt(x.daysInMonth)) / BigInt(x.dayOfMonth), 10_000n); // nearest ৳100
  if (projected <= x.planned && x.spent <= x.planned) return null;
  const already = x.spent > x.planned;
  return {
    kind: "BUDGET_OVERRUN", severity: already ? "CRITICAL" : "WARNING",
    title: already ? "Budget already overspent" : "On pace to overspend this month",
    body: already
      ? `You have spent ${formatBDT(x.spent)} against a ${formatBDT(x.planned)} plan (${formatBDT(x.spent - x.planned)} over).`
      : `At this pace you'll spend about ${formatBDT(projected)} against a ${formatBDT(x.planned)} plan (${formatBDT(projected - x.planned)} over).`,
    link: "/budget", linkLabel: "Rebalance the budget", key: `BUDGET_OVERRUN|${x.month}|${already ? "over" : "pace"}`,
  };
}

/** Cash shortage: bills due in the next N days add up to more than the wallets hold. */
export function cashShortage(x: { billsDue: Paisa; available: Paisa; days: number; day: string }): Draft | null {
  if (x.billsDue <= x.available) return null;
  return {
    kind: "CASH_SHORTAGE", severity: "CRITICAL", title: `Bills in the next ${x.days} days exceed your balance`,
    body: `${formatBDT(x.billsDue)} is due but your wallets hold ${formatBDT(x.available)} — short by ${formatBDT(x.billsDue - x.available)}.`,
    link: "/bills", linkLabel: "See upcoming bills", key: `CASH_SHORTAGE|${x.day}`,
  };
}

/** Rising debt burden: formal installments above the threshold % of income. */
export function debtBurden(x: { installments: Paisa; income: Paisa; thresholdPct: number; month: string }): Draft | null {
  const dti = percent(x.installments, x.income);
  if (x.income <= 0n || dti <= x.thresholdPct) return null;
  return {
    kind: "DEBT_BURDEN", severity: dti > x.thresholdPct + 10 ? "CRITICAL" : "WARNING", title: `Debt-to-income is ${dti}%`,
    body: `Loan installments of ${formatBDT(x.installments)} take ${dti}% of your ${formatBDT(x.income)} income (your limit: ${x.thresholdPct}%).`,
    link: "/debts", linkLabel: "Plan a repayment strategy", key: `DEBT_BURDEN|${x.month}`,
  };
}

/** Emergency fund below N months of essentials. */
export function lowFund(x: { saved: Paisa; essentials: Paisa; months: number; month: string }): Draft | null {
  const floor = x.essentials * BigInt(x.months);
  if (x.essentials <= 0n || x.saved >= floor) return null;
  return {
    kind: "LOW_FUND", severity: "CRITICAL", title: `Emergency fund below ${x.months} month${x.months > 1 ? "s" : ""} of essentials`,
    body: `You have ${formatBDT(x.saved)} saved; ${x.months} month${x.months > 1 ? "s" : ""} of essentials is ${formatBDT(floor)}.`,
    link: "/emergency-fund", linkLabel: "Top up the fund", key: `LOW_FUND|${x.month}`,
  };
}

/** Unusually large transaction: more than N× the category's average. */
export function largeTransaction(x: { amount: Paisa; average: Paisa; multiple: number; category: string; description: string; txId: string }): Draft | null {
  if (x.average <= 0n || x.amount <= x.average * BigInt(x.multiple)) return null;
  const times = Math.round((Number(x.amount) / Number(x.average)) * 10) / 10;
  return {
    kind: "LARGE_TX", severity: "WARNING", title: `Large ${x.category} payment`,
    body: `"${x.description}" (${formatBDT(x.amount)}) is ${times}× your usual ${x.category} spend of ${formatBDT(x.average)}.`,
    link: "/transactions", linkLabel: "Review the transaction", key: `LARGE_TX|${x.txId}`,
  };
}

/** A goal falling behind its schedule. */
export function goalBehind(x: { goalId: string; name: string; saved: Paisa; expected: Paisa; month: string }): Draft | null {
  if (x.saved * 10n >= x.expected * 9n) return null;
  return {
    kind: "GOAL_BEHIND", severity: "INFO", title: `${x.name} is falling behind`,
    body: `${formatBDT(x.saved)} saved; ${formatBDT(x.expected)} was planned by now.`,
    link: "/goals", linkLabel: "See your options", key: `GOAL_BEHIND|${x.goalId}|${x.month}`,
  };
}

/** Is "HH:MM" inside quiet hours? Handles windows that cross midnight (22:00–07:00). */
export function inQuietHours(time: string, start: string | null, end: string | null): boolean {
  if (!start || !end || start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}

// ── Sections for the alerts popup ──

export type SegmentTone = "amber" | "blue" | "red" | "green" | "violet" | "neutral";
export type Segment = { key: string; label: string; icon: string; tone: SegmentTone; kinds: string[] };

/** Every alert kind belongs to one area of money. Colours follow the buckets (Debt red, Savings green, Goals violet…). */
export const SEGMENTS: Segment[] = [
  { key: "spending", label: "Spending & budget", icon: "chart-pie", tone: "amber", kinds: ["BUDGET_OVERRUN", "LARGE_TX"] },
  { key: "bills", label: "Bills & cash", icon: "calendar", tone: "blue", kinds: ["CASH_SHORTAGE"] },
  { key: "debt", label: "Debt", icon: "hand-coins", tone: "red", kinds: ["DEBT_BURDEN"] },
  { key: "fund", label: "Emergency fund", icon: "shield", tone: "green", kinds: ["LOW_FUND"] },
  { key: "goals", label: "Goals", icon: "target", tone: "violet", kinds: ["GOAL_BEHIND"] },
];
const OTHER: Segment = { key: "other", label: "Other", icon: "bell", tone: "neutral", kinds: [] };

/** The section an alert kind belongs to ("Other" for a kind no section lists). */
export function segmentOf(kind: string): Segment {
  return SEGMENTS.find((s) => s.kinds.includes(kind)) ?? OTHER;
}

const RANK: Record<string, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };

/**
 * Put alerts into their sections, in the order of SEGMENTS, leaving out empty sections.
 * Inside a section: unread first, then the most severe; ties keep the order given (newest first).
 */
export function groupBySegment<T extends { kind: string; severity: string; read: boolean }>(alerts: T[]) {
  return [...SEGMENTS, OTHER]
    .map((s) => {
      const items = alerts
        .filter((a) => segmentOf(a.kind).key === s.key)
        .sort((a, b) => Number(a.read) - Number(b.read) || (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3));
      return { key: s.key, label: s.label, icon: s.icon, tone: s.tone, count: items.length, unread: items.filter((a) => !a.read).length, alerts: items };
    })
    .filter((s) => s.count > 0);
}
