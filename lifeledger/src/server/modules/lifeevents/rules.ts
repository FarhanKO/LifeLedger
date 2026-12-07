// Life-Event Financial Planner maths (Member 4 · Shifat). Pure functions, unit-tested.
// Future cost = today's cost × (1 + inflation rate)^years, rounded to ৳100.
import { ceilTo, type Paisa } from "@/server/core/money";

export function yearsUntil(today: Date, eventDate: Date): number {
  const months = (eventDate.getUTCFullYear() - today.getUTCFullYear()) * 12 + eventDate.getUTCMonth() - today.getUTCMonth();
  return Math.max(0, months) / 12;
}

export function futureCost(todayCost: Paisa, years: number, inflationBps: number): Paisa {
  const factor = Math.pow(1 + inflationBps / 10000, years);
  return BigInt(Math.round((Number(todayCost) * factor) / 10_000)) * 10_000n;
}

/** Monthly saving that reaches the future cost by the event (at least 1 month). */
export function monthlyNeeded(cost: Paisa, saved: Paisa, months: number): Paisa {
  const left = cost - saved;
  return left > 0n ? ceilTo(left / BigInt(Math.max(1, months)), 1_000n) : 0n;
}

export type Verdict = "AFFORDABLE" | "WITH_ADJUSTMENTS" | "NOT_YET";

/**
 * Affordable: the monthly saving fits in the free savings capacity AND the ongoing cost fits in the surplus.
 * With adjustments: it fits once discretionary spending is trimmed (the flexible room).
 * Not yet affordable: neither.
 */
export function verdict(x: { needed: Paisa; free: Paisa; flexible: Paisa; ongoing: Paisa; surplus: Paisa }): Verdict {
  if (x.needed <= x.free && x.ongoing <= x.surplus) return "AFFORDABLE";
  if (x.needed <= x.free + x.flexible && x.ongoing <= x.surplus + x.flexible) return "WITH_ADJUSTMENTS";
  return "NOT_YET";
}

/** The earliest month (from now, up to 10 years) when saving for it fits in the free capacity. */
export function earliestAffordableMonths(todayCost: Paisa, saved: Paisa, inflationBps: number, free: Paisa): number | null {
  if (free <= 0n) return null;
  for (let m = 1; m <= 120; m++) {
    if (monthlyNeeded(futureCost(todayCost, m / 12, inflationBps), saved, m) <= free) return m;
  }
  return null;
}

/** Smallest trim (in 5% steps, up to 50%) of the components that makes the monthly saving fit. */
export function trimToFit(todayCost: Paisa, saved: Paisa, years: number, months: number, inflationBps: number, free: Paisa): number | null {
  for (let pct = 5; pct <= 50; pct += 5) {
    const cost = futureCost((todayCost * BigInt(100 - pct)) / 100n, years, inflationBps);
    if (monthlyNeeded(cost, saved, months) <= free) return pct;
  }
  return null;
}

export type AnswersPatch = {
  marital?: "Married";
  childrenDelta?: number;
  housing?: "RENT" | "OWN";
  incomeType?: "SALARY" | "BUSINESS";
  essentialsDelta?: number; // taka a month
};

/** How each event changes the financial assessment once it happens. */
export function assessmentChange(type: string, monthlyCostTaka: number): AnswersPatch {
  switch (type) {
    case "MARRIAGE": return { marital: "Married", essentialsDelta: monthlyCostTaka };
    case "CHILD": return { childrenDelta: 1, essentialsDelta: monthlyCostTaka };
    case "MOVING_OUT": return { housing: "RENT", essentialsDelta: monthlyCostTaka };
    case "HOME": return { housing: "OWN", essentialsDelta: monthlyCostTaka };
    case "JOB_CHANGE": return { incomeType: "SALARY", essentialsDelta: monthlyCostTaka };
    case "BUSINESS": return { incomeType: "BUSINESS", essentialsDelta: monthlyCostTaka };
    default: return { essentialsDelta: monthlyCostTaka };
  }
}
