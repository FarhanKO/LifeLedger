// Tax Rebate & Investment Planner + Grow Your Money maths (Member 3 · Taufiqur). Pure functions, unit-tested.
// Income Tax Act 2023: rebate = lowest of 3% of taxable income, 15% of eligible investment or ৳10 lakh.
// Slabs, limits and caps come from the admin's TaxYear row, never from this file.
import { ceilTo, sumPaisa, toPaisa, type Paisa } from "@/server/core/money";

export type Slab = { width: number | null; ratePct: number }; // taka; null width = "the rest"
export type TaxYearRules = {
  taxFree: Record<string, number>;
  slabs: Slab[];
  salaryExemptCap: Paisa;
  rebateIncomePct: number;
  rebateInvestPct: number;
  rebateCap: Paisa;
  minimumTax: Record<string, number>;
  freelanceExempt: boolean; // the law exempts individual freelance (IT-enabled services) income this year
};
export type TaxInputs = {
  grossSalary: Paisa; festivalBonus: Paisa; businessIncome: Paisa; freelanceIncome: Paisa; otherIncome: Paisa;
  taxPaid: Paisa; // already paid this year (deducted at source or advance tax)
  freelanceClaim: boolean; // the user says their freelance income qualifies (paid through a bank)
  category: string; location: string;
};

const tk = (n: number) => toPaisa(n.toFixed(2));
const min = (...v: Paisa[]) => v.reduce((a, b) => (b < a ? b : a));

/** Salary exemption: the lower of one third of salary (bonuses included) or the yearly cap. */
export function salaryExemption(salary: Paisa, cap: Paisa): Paisa {
  return min(salary / 3n, cap);
}

/** Taxable income: salary after its exemption + business + other income + freelance income, unless the year has the
 *  freelance exemption and the user claims it (the app cannot check the conditions, so it is never assumed). */
export function taxableIncome(i: TaxInputs, y: TaxYearRules) {
  const salary = i.grossSalary + i.festivalBonus;
  const exemption = salaryExemption(salary, y.salaryExemptCap);
  const freelanceExempt = y.freelanceExempt && i.freelanceClaim ? i.freelanceIncome : 0n;
  return { salary, exemption, freelanceExempt, taxable: salary - exemption + i.businessIncome + i.otherIncome + i.freelanceIncome - freelanceExempt };
}

/** Progressive NBR slabs: the first part (tax-free limit for the taxpayer's category) at 0%, then each slab's rate. */
export function slabTax(taxable: Paisa, taxFree: Paisa, slabs: Slab[]) {
  const rows: { label: string; portion: Paisa; ratePct: number; tax: Paisa }[] = [];
  let left = taxable;
  const free = min(left, taxFree);
  rows.push({ label: "Tax-free limit", portion: free, ratePct: 0, tax: 0n });
  left -= free;
  for (const s of slabs) {
    if (left <= 0n) break;
    const portion = s.width === null ? left : min(left, tk(s.width));
    const tax = (portion * BigInt(Math.round(s.ratePct * 100)) + 5_000n) / 10_000n;
    rows.push({ label: s.width === null ? "Remaining income" : `Next ${s.width.toLocaleString("en-IN")}`, portion, ratePct: s.ratePct, tax });
    left -= portion;
  }
  return { rows, gross: sumPaisa(rows.map((r) => r.tax)) };
}

/** The maximum legal rebate for an eligible investment amount. */
export function rebate(taxable: Paisa, invested: Paisa, y: TaxYearRules): Paisa {
  return min((taxable * BigInt(y.rebateIncomePct)) / 100n, (invested * BigInt(y.rebateInvestPct)) / 100n, y.rebateCap);
}

/** The full calculation: gross tax → rebate → tax payable (never below the minimum tax once income is taxable) → minus tax already paid. */
export function computeTax(i: TaxInputs, y: TaxYearRules, invested: Paisa) {
  const t = taxableIncome(i, y);
  const taxFree = tk(y.taxFree[i.category] ?? y.taxFree.GENERAL);
  const slabs = slabTax(t.taxable, taxFree, y.slabs);
  const minimum = t.taxable > taxFree ? tk(y.minimumTax[i.location] ?? 0) : 0n;
  const maxUseful = slabs.gross > minimum ? slabs.gross - minimum : 0n; // a rebate can't push tax below the minimum
  const r = min(rebate(t.taxable, invested, y), maxUseful);
  const payable = t.taxable > taxFree ? (slabs.gross - r > minimum ? slabs.gross - r : minimum) : 0n;
  // Tax already paid comes off what is payable; paying more than the year's tax leaves a refund to claim.
  const due = payable > i.taxPaid ? payable - i.taxPaid : 0n;
  const refund = i.taxPaid > payable ? i.taxPaid - payable : 0n;
  // Investment that earns the biggest useful rebate: rebate ÷ 15% (capped by 3% of income, ৳10 lakh and the minimum tax).
  const bestRebate = min(rebate(t.taxable, t.taxable * 100n, y), maxUseful);
  const investForBest = ceilTo((bestRebate * 100n) / BigInt(y.rebateInvestPct), 10_000n);
  return { ...t, taxFree, slabs: slabs.rows, gross: slabs.gross, minimum, rebate: r, payable, paid: i.taxPaid, due, refund, bestRebate, investForBest };
}

export type RiskProfile = "CONSERVATIVE" | "BALANCED" | "GROWTH";

/** Which eligible options to fill first for each risk profile. */
const ORDER: Record<RiskProfile, string[]> = {
  CONSERVATIVE: ["DPS", "SANCHAYAPATRA", "TBOND", "INSURANCE"],
  BALANCED: ["DPS", "SANCHAYAPATRA", "MUTUAL_FUND", "TBOND"],
  GROWTH: ["MUTUAL_FUND", "SHARES", "DPS", "SANCHAYAPATRA"],
};

/** "What to Invest": spread the amount still needed over eligible options, in profile order, within each option's room. */
export function whatToInvest(needed: Paisa, profile: RiskProfile, options: { key: string; name: string; room: Paisa | null }[]) {
  let left = needed;
  const plan: { key: string; name: string; amount: Paisa }[] = [];
  for (const key of ORDER[profile]) {
    const o = options.find((x) => x.key === key);
    if (!o || left <= 0n) continue;
    const amount = o.room === null || o.room > left ? left : o.room;
    if (amount > 0n) plan.push({ key, name: o.name, amount: ceilTo(amount, 10_000n) });
    left -= amount;
  }
  return { plan, uncovered: left > 0n ? left : 0n };
}

/** Risk-profile quiz: five answers scored 1–3 → 5–8 Conservative, 9–11 Balanced, 12–15 Growth. */
export function riskProfile(answers: number[]): RiskProfile {
  const total = answers.reduce((a, b) => a + b, 0);
  return total <= 8 ? "CONSERVATIVE" : total <= 11 ? "BALANCED" : "GROWTH";
}

export type OptionInfo = { key: string; name: string; risk: string; minYears: number; maxYears: number | null; growthOnly: boolean; returnMinBps: number; returnMaxBps: number };

const ALLOWED_RISK: Record<RiskProfile, string[]> = { CONSERVATIVE: ["LOW"], BALANCED: ["LOW", "MEDIUM"], GROWTH: ["LOW", "MEDIUM", "HIGH"] };

/** Options that suit a goal's time horizon and the user's risk profile (DSE shares only for 5+ year Growth goals). */
export function suitableOptions(years: number, profile: RiskProfile, options: OptionInfo[]) {
  return options.filter(
    (o) => years >= o.minYears && (o.maxYears === null || years <= o.maxYears) && ALLOWED_RISK[profile].includes(o.risk) && (!o.growthOnly || (profile === "GROWTH" && years >= 5)),
  );
}

/**
 * Idle versus invested after inflation: saving `monthly` for `months` at a yearly return, then shown in today's taka
 * (divided by (1 + inflation)^years). An estimate, rounded to the taka.
 */
export function projection(monthly: Paisa, months: number, returnBps: number, inflationPct: number) {
  const r = returnBps / 10000 / 12;
  let value = 0;
  for (let m = 0; m < months; m++) value = value * (1 + r) + Number(monthly);
  const deflate = Math.pow(1 + inflationPct / 100, months / 12);
  const toPaisaRounded = (v: number) => BigInt(Math.round(v / 100)) * 100n;
  return { nominal: toPaisaRounded(value), real: toPaisaRounded(value / deflate), paidIn: monthly * BigInt(months) };
}

/** Fiscal year (July–June) of a day: 9 Nov 2026 → "2026-27". */
export function fiscalYearOf(day: Date): string {
  const y = day.getUTCMonth() >= 6 ? day.getUTCFullYear() : day.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}
