// Emergency-fund, runway and Resilience Score maths (Member 3 · Taufiqur). Pure functions, unit-tested.
// FR example: freelancer, 2 dependents, ৳25,000 essentials → 3 + 2 + 3 = 8 months = ৳2,00,000.
import { ceilTo, formatBDT, type Paisa } from "@/server/core/money";

export type IncomeKind = "SALARY" | "BUSINESS" | "FREELANCE" | "STUDENT";

/** Target months: 3 base + 1 per dependent (up to 3) + 3 for irregular income. */
export function targetMonths(dependents: number, irregularIncome: boolean) {
  const base = 3;
  const forDependents = Math.min(dependents, 3);
  const forIrregular = irregularIncome ? 3 : 0;
  return { base, forDependents, forIrregular, total: base + forDependents + forIrregular };
}

/** Months the liquid savings last at a monthly shortfall (one decimal). null = no shortfall. */
export function runwayMonths(liquid: Paisa, shortfall: Paisa): number | null {
  if (shortfall <= 0n) return null;
  return Math.round((Number(liquid) / Number(shortfall)) * 10) / 10;
}

/** Monthly saving that closes the gap in `months`, rounded up to ৳50 (৳88,000 / 12 → ৳7,350). */
export function monthlyToClose(gap: Paisa, months: number): Paisa {
  return ceilTo(gap / BigInt(months), 5_000n);
}

/** Month count until the gap is closed at a monthly saving. */
export function monthsToTarget(gap: Paisa, monthly: Paisa): number | null {
  if (gap <= 0n) return 0;
  if (monthly <= 0n) return null;
  return Math.ceil(Number(gap) / Number(monthly));
}

/** Balance at the start of each month for 13 months (null once the money has run out). */
export function balancePath(liquid: Paisa, shortfall: Paisa, months = 13): (Paisa | null)[] {
  return Array.from({ length: months }, (_, m) => {
    const balance = liquid - shortfall * BigInt(m);
    return balance >= 0n ? balance : null;
  });
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** When the money runs out, in words: 4.2 months after 9 Nov → "mid-March". */
export function outOfCashLabel(today: Date, months: number): string {
  const at = new Date(today.getTime() + months * 30.44 * 24 * 3600 * 1000);
  const day = at.getUTCDate();
  const part = day <= 10 ? "early" : day <= 20 ? "mid" : "late";
  return `${part}-${MONTHS[at.getUTCMonth()]}`;
}

export type ScoreInput = {
  liquid: Paisa; committed: Paisa; targetMonths: number;
  monthlySaving: Paisa; baselineIncome: Paisa; monthlyDebt: Paisa; incomeKind: IncomeKind;
};

// How dependable each kind of income is (salary = fully stable).
const STABILITY: Record<IncomeKind, number> = { SALARY: 1, BUSINESS: 0.7, FREELANCE: 0.5, STUDENT: 0.5 };
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Financial Resilience Score (0–100) from the requirement's weights:
 * runway coverage 35% · savings rate 25% · debt-to-income 25% · income stability 15%.
 */
export function resilience(i: ScoreInput) {
  const runway = runwayMonths(i.liquid, i.committed) ?? i.targetMonths; // same 1-decimal runway the screen shows
  const income = Number(i.baselineIncome) || 1;
  const runwayPts = 35 * Math.min(1, runway / i.targetMonths); // full marks when runway reaches the target
  const savingsPts = 25 * Math.min(1, Number(i.monthlySaving) / income / 0.2); // full marks at a 20% savings rate
  const dtiPts = 25 * Math.max(0, 1 - Number(i.monthlyDebt) / income / 0.5); // zero at 50% of income on EMIs
  const stabilityPts = 15 * STABILITY[i.incomeKind];
  const score = Math.round(runwayPts + savingsPts + dtiPts + stabilityPts);
  return {
    score,
    band: band(score),
    components: [
      { key: "runway", label: "Runway coverage", weight: 35, points: round1(runwayPts) },
      { key: "savings", label: "Savings rate", weight: 25, points: round1(savingsPts) },
      { key: "dti", label: "Debt-to-income", weight: 25, points: round1(dtiPts) },
      { key: "stability", label: "Income stability", weight: 15, points: round1(stabilityPts) },
    ],
  };
}

export const BANDS = [
  { name: "Fragile", from: 0, to: 39 },
  { name: "Vulnerable", from: 40, to: 59 },
  { name: "Stable", from: 60, to: 79 },
  { name: "Resilient", from: 80, to: 100 },
] as const;

export function band(score: number) {
  return BANDS.find((b) => score >= b.from && score <= b.to) ?? BANDS[0];
}

export type ActionKey = "SAVE_MORE" | "CUT_SPENDING" | "PAY_DEBT";

/** Try a few realistic actions and return the one that raises the score the most (ties: the first one). */
export function bestAction(i: ScoreInput, monthsAhead = 4) {
  const base = resilience(i).score;
  const options: { key: ActionKey; action: string; input: ScoreInput }[] = [
    { key: "SAVE_MORE", action: "Add ৳3,000 a month to the fund", input: { ...i, monthlySaving: i.monthlySaving + 300_000n, liquid: i.liquid + 300_000n * BigInt(monthsAhead) } },
    { key: "CUT_SPENDING", action: "Cut monthly spending by 10%", input: { ...i, committed: (i.committed * 90n) / 100n } },
    { key: "PAY_DEBT", action: "Pay ৳1,000 a month extra on your loan", input: { ...i, monthlyDebt: i.monthlyDebt > 100_000n ? i.monthlyDebt - 100_000n : 0n } },
  ];
  const scored = options.map((o) => ({ key: o.key, action: o.action, score: resilience(o.input).score, runway: runwayMonths(o.input.liquid, o.input.committed) }));
  const best = [...scored].sort((a, b) => b.score - a.score)[0];
  return { ...best, gain: best.score - base, options: scored };
}

/**
 * Plain-language explanation built only from the numbers above (the template the AI layer falls back to).
 * It is educational, not personal advice.
 */
export function explain(x: { months: ReturnType<typeof targetMonths>; essentials: Paisa; target: Paisa; saved: Paisa; gap: Paisa; monthlyNeeded: Paisa; runwayStops: number | null; score: number; band: string }) {
  const parts = [
    `Your target is ${x.months.total} months of essential spending (${formatBDT(x.essentials)} a month), so ${formatBDT(x.target)}.`,
    `Everyone starts at ${x.months.base} months.` +
      (x.months.forDependents ? ` People who depend on you add ${x.months.forDependents}.` : "") +
      (x.months.forIrregular ? ` Irregular income adds ${x.months.forIrregular}, because a quiet month can come without warning.` : ""),
    x.gap > 0n
      ? `You have ${formatBDT(x.saved)} saved. Putting ${formatBDT(x.monthlyNeeded)} aside each month closes the ${formatBDT(x.gap)} gap in about a year.`
      : `You have ${formatBDT(x.saved)} saved — the target is reached. Extra savings can now go to your goals.`,
    x.runwayStops === null
      ? "Even with no income your committed costs are covered."
      : `If your income stopped today, your liquid savings would cover your committed costs for about ${x.runwayStops} months.`,
    `Your Resilience Score is ${x.score} (${x.band}).`,
  ];
  return parts.join(" ");
}
