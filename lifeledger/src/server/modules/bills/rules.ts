// Bills & big-event maths. Pure functions only (no database), unit-tested in rules.test.ts.
import type { Frequency } from "@/generated/prisma/enums";
import { ceilTo, percent, roundTo, type Paisa } from "@/server/core/money";
import { addDays, daysBetween, daysInMonth } from "@/server/core/time";

const MONTH_STEP: Record<Frequency, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
const HUNDRED_TAKA: Paisa = 10_000n;

export type BillSchedule = { frequency: Frequency; dueDay: number; startOn: Date };

/** Months counted from year 0, so "every 3 months" is just a modulo. */
function monthIndex(day: Date): number {
  return day.getUTCFullYear() * 12 + day.getUTCMonth();
}

/** Every due date of a bill with from <= date < to. A due day of 31 becomes 30/28 in shorter months. */
export function dueDatesBetween(bill: BillSchedule, from: Date, to: Date): Date[] {
  const dates: Date[] = [];
  const first = monthIndex(bill.startOn);
  for (let i = Math.max(monthIndex(from), first); i <= monthIndex(to); i++) {
    if ((i - first) % MONTH_STEP[bill.frequency] !== 0) continue;
    const year = Math.floor(i / 12);
    const month = i % 12;
    const due = new Date(Date.UTC(year, month, Math.min(bill.dueDay, daysInMonth(year, month))));
    if (due >= from && due < to && due >= bill.startOn) dates.push(due);
  }
  return dates;
}

/** First due date on or after a day (used as the default start of a new bill). */
export function firstDueOnOrAfter(dueDay: number, day: Date): Date {
  const y = day.getUTCFullYear();
  const m = day.getUTCMonth();
  const thisMonth = new Date(Date.UTC(y, m, Math.min(dueDay, daysInMonth(y, m))));
  if (thisMonth >= day) return thisMonth;
  const next = new Date(Date.UTC(y, m + 1, 1));
  return new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), Math.min(dueDay, daysInMonth(next.getUTCFullYear(), next.getUTCMonth()))));
}

export type OccurrenceStatus = "PAID" | "DUE" | "OVERDUE";

/**
 * A bill counts as paid when the user recorded the payment in Transactions instead of pressing "Pay":
 * an expense in the bill's category, at least 90% of its amount, from 20 days before to 10 days after the due date.
 * Each transaction can pay only one occurrence (`used` remembers the ones already matched).
 */
export function matchesPayment(bill: { categoryId: string; amount: bigint }, dueOn: Date, tx: { id: string; categoryId: string; amount: bigint; day: Date }, used: Set<string>) {
  if (used.has(tx.id) || tx.categoryId !== bill.categoryId) return false;
  if (tx.amount * 10n < bill.amount * 9n) return false;
  const days = Math.round((tx.day.getTime() - dueOn.getTime()) / 86_400_000);
  return days >= -20 && days <= 10;
}

export function occurrenceStatus(dueOn: Date, paid: boolean, today: Date): OccurrenceStatus {
  if (paid) return "PAID";
  return dueOn < today ? "OVERDUE" : "DUE";
}

/** Short status line for the Upcoming list. null = nothing urgent, show the bill's own note. */
export function dueLabel(dueOn: Date, today: Date, status: OccurrenceStatus): string | null {
  if (status === "PAID") return "Paid";
  const days = daysBetween(today, dueOn);
  if (days < 0) return `Overdue · ${-days} day${days === -1 ? "" : "s"}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days <= 3) return `In ${days} days`;
  return null;
}

/** RRULE for the Google Calendar recurring event. */
export function recurrenceRule(frequency: Frequency): string {
  return frequency === "YEARLY" ? "RRULE:FREQ=YEARLY" : `RRULE:FREQ=MONTHLY;INTERVAL=${MONTH_STEP[frequency]}`;
}

/** Bill-to-balance check: are the bills due before payday more than the money we have? */
export function balanceCheck(due: Paisa, available: Paisa) {
  const short = due > available ? due - available : 0n;
  return { short, ok: short === 0n, suggestedMove: ceilTo(short, HUNDRED_TAKA) };
}

// ── Big-event countdown ──

export type BigEventPlanInput = { eventOn: Date; planStart: Date; target: Paisa; saved: Paisa; reminderDays: number[] };

/**
 * Countdown + preparation plan. Example from the screens: ৳12,000 wedding on 27 Nov, ৳4,500 saved,
 * 18 days left → set aside ৳2,900 a week; saving started 23 Oct so we expected ৳5,829 by now → behind by ৳1,300.
 */
export function eventPlan(e: BigEventPlanInput, today: Date) {
  const daysLeft = Math.max(0, daysBetween(today, e.eventOn));
  const remaining = e.target > e.saved ? e.target - e.saved : 0n;
  const perWeek = daysLeft > 0 ? roundTo((remaining * 7n) / BigInt(daysLeft), HUNDRED_TAKA) : remaining;
  // With less than a month to go, "per month" is simply everything that is left.
  const perMonth = daysLeft > 30 ? roundTo((remaining * 30n) / BigInt(daysLeft), HUNDRED_TAKA) : remaining;

  // On a straight-line plan from planStart to the event, how much should be saved by today?
  const totalDays = Math.max(1, daysBetween(e.planStart, e.eventOn));
  const elapsed = Math.min(totalDays, Math.max(0, daysBetween(e.planStart, today)));
  const expected = (e.target * BigInt(elapsed)) / BigInt(totalDays);
  const behindBy = expected > e.saved ? roundTo(expected - e.saved, HUNDRED_TAKA) : 0n;

  // Reminders get more urgent when the set-aside is behind schedule.
  const status = remaining === 0n ? "READY" : behindBy === 0n ? "ON_TRACK" : daysLeft <= 7 ? "URGENT" : "BEHIND";
  const reminders = [...e.reminderDays]
    .sort((a, b) => b - a)
    .map((days) => {
      const on = addDays(e.eventOn, -days);
      return { days, on, sent: on <= today };
    });
  return { daysLeft, remaining, perWeek, perMonth, percent: percent(e.saved, e.target), expected, behindBy, status, reminders };
}
