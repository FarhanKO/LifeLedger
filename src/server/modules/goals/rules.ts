// Savings Goal Planner maths (Member 2 · Nafis). Pure functions, unit-tested.
// Required monthly contribution = (target − saved) ÷ months left; the priority waterfall answers "What should I do first?".
import { ceilTo, sumPaisa, type Paisa } from "@/server/core/money";

/** Whole months from today to the target date (at least 1). */
export function monthsLeft(today: Date, targetDate: Date): number {
  const m = (targetDate.getUTCFullYear() - today.getUTCFullYear()) * 12 + targetDate.getUTCMonth() - today.getUTCMonth();
  return Math.max(1, m);
}

/** (target − saved) ÷ months left, rounded up to ৳10. */
export function requiredMonthly(target: Paisa, saved: Paisa, months: number): Paisa {
  const left = target - saved;
  if (left <= 0n) return 0n;
  return ceilTo(left / BigInt(Math.max(1, months)), 1_000n);
}

export type WaterfallGoal = { id: string; name: string; required: Paisa; priority: number; targetDate: Date };
export type WaterfallInput = {
  capacity: Paisa; // monthly savings capacity from the budget
  essentials: Paisa; // one month of essentials = the starter emergency fund
  efSaved: Paisa;
  efMonthly: Paisa; // monthly saving that completes the full fund in 12 months
  efGap: Paisa;
  highInterestDebt: Paisa; // balance of debts above 15% a year
  goals: WaterfallGoal[];
};

/**
 * Priority waterfall: monthly savings go, in order, to (1) a one-month starter emergency fund, (2) extra payments on
 * debt above 15% a year, (3) the full emergency fund, then (4) goals by priority and deadline. What is left is free.
 */
export function waterfall(x: WaterfallInput) {
  let left = x.capacity;
  const take = (need: Paisa) => {
    const got = need < left ? need : left;
    left -= got;
    return got;
  };
  const starterNeed = x.essentials > x.efSaved ? x.essentials - x.efSaved : 0n;
  const steps: { key: string; label: string; need: Paisa; allocated: Paisa; goalId?: string }[] = [];
  steps.push({ key: "STARTER_EF", label: "Starter emergency fund (1 month)", need: starterNeed, allocated: take(starterNeed) });
  steps.push({ key: "HIGH_DEBT", label: "Extra on debt above 15%", need: x.highInterestDebt, allocated: take(x.highInterestDebt) });
  const efNeed = x.efGap > 0n ? (x.efMonthly < x.efGap ? x.efMonthly : x.efGap) : 0n;
  steps.push({ key: "FULL_EF", label: "Full emergency fund", need: efNeed, allocated: take(efNeed) });
  const ordered = [...x.goals].sort((a, b) => a.priority - b.priority || a.targetDate.getTime() - b.targetDate.getTime());
  for (const g of ordered) steps.push({ key: "GOAL", goalId: g.id, label: g.name, need: g.required, allocated: take(g.required) });
  steps.push({ key: "FREE", label: "Free to invest or spend", need: 0n, allocated: left });
  return steps;
}

export type GoalStatus = "ON_TRACK" | "AT_RISK" | "NOT_FEASIBLE" | "DONE";

/**
 * Not Feasible: it needs more each month than the whole savings capacity.
 * At Risk: the waterfall can't give it what it needs, or it is more than 10% behind its straight-line schedule.
 */
export function goalStatus(x: { required: Paisa; allocated: Paisa; capacity: Paisa; saved: Paisa; target: Paisa; expectedByNow: Paisa }): GoalStatus {
  if (x.saved >= x.target) return "DONE";
  if (x.required > x.capacity) return "NOT_FEASIBLE";
  if (x.allocated < x.required || x.saved * 10n < x.expectedByNow * 9n) return "AT_RISK";
  return "ON_TRACK";
}

/** What should have been saved by now on a straight line from the start to the target date. */
export function expectedByNow(target: Paisa, start: Date, end: Date, today: Date): Paisa {
  const total = end.getTime() - start.getTime();
  if (total <= 0) return target;
  const done = Math.min(1, Math.max(0, (today.getTime() - start.getTime()) / total));
  return BigInt(Math.round(Number(target) * done));
}

export function milestones(saved: Paisa, target: Paisa) {
  return [25, 50, 75, 100].map((p) => ({ percent: p, reached: saved * 100n >= target * BigInt(p) }));
}

/** Months until the rest is saved at a monthly pace (null when nothing is being saved). */
export function monthsToFinish(remaining: Paisa, pace: Paisa): number | null {
  if (remaining <= 0n) return 0;
  if (pace <= 0n) return null;
  return Math.ceil(Number(remaining) / Number(pace));
}

/** Options when a goal is not on track: a later date at the pace it can get, or a lower target by the same date. */
export function goalOptions(x: { remaining: Paisa; saved: Paisa; pace: Paisa; monthsLeft: number }) {
  const extendMonths = monthsToFinish(x.remaining, x.pace);
  const lowerTarget = ((x.saved + x.pace * BigInt(x.monthsLeft)) / 100_000n) * 100_000n; // rounded down to ৳1,000
  return { extendMonths, lowerTarget };
}

export const totalAllocated = (steps: { allocated: Paisa }[]) => sumPaisa(steps.map((s) => s.allocated));
