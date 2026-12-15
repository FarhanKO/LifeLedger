// Life-stage classifier and Financial Snapshot maths (Member 2 · Nafis). Pure functions, unit-tested.
// Answers keep amounts in taka (as typed by the user); money maths converts them to paisa.
import { ceilTo, formatBDT, percent, sumPaisa, toPaisa, type Paisa } from "@/server/core/money";

export type IncomeType = "SALARY" | "FREELANCE" | "BUSINESS" | "STUDENT";
export type IncomeSource = "Salary" | "Freelance" | "Business" | "Remittance" | "Family support" | "Tuition / part-time";

export type Answers = {
  // type = the main income (decides stability); sources = every kind of money coming in.
  income: { type: IncomeType; sources?: IncomeSource[]; lowestMonth: number; typicalMonth: number };
  household: { marital: "Single" | "Married" | "Divorced / widowed"; parents: number; children: number; siblings: number; monthlySupport: number; sharesHousehold: boolean; taxpayer?: "GENERAL" | "WOMAN_SENIOR" | "DISABLED" | "FREEDOM_FIGHTER" };
  housing: { type: "RENT" | "OWN" | "FAMILY"; rent: number; city: string };
  obligations: { essentials: number; utilities: number; other: number };
  // wallets = cash, bank and mobile wallets; dps = DPS / FDR. land is optional (older versions don't have it).
  savings: { emergencyFund: number; wallets: number; dps: number; gold: number; land?: number; other: number };
  debts: { name: string; balance: number; ratePct: number; emi: number }[];
  goals: { name: string; amount: number; by: string }[];
};

const tk = (n: number) => toPaisa(n.toFixed(2));

export function isIrregular(a: Answers) {
  return a.income.type === "FREELANCE" || a.income.type === "BUSINESS";
}

export function dependents(a: Answers) {
  return a.household.parents + a.household.children + a.household.siblings;
}

/** The six life stages from the requirement, checked in priority order. */
export function classify(a: Answers): { lifeStage: string; detail: string } {
  const savings = sumPaisa(Object.values(a.savings).map((v) => tk(v ?? 0)));
  let lifeStage: string;
  if (a.income.type === "STUDENT") lifeStage = "Student";
  else if (isIrregular(a)) lifeStage = "Freelancer · Irregular income";
  else if (a.household.children > 0) lifeStage = "Family with dependents";
  else if (a.household.marital === "Married") lifeStage = "Newly married";
  else if (savings < tk(50000)) lifeStage = "First-time earner";
  else lifeStage = "Young professional";

  const h = a.household;
  const people = [
    h.parents ? `supports ${h.parents} parent${h.parents > 1 ? "s" : ""}` : null,
    h.children ? `${h.children} child${h.children > 1 ? "ren" : ""}` : null,
    h.siblings ? `helps ${h.siblings} sibling${h.siblings > 1 ? "s" : ""}` : null,
  ].filter(Boolean);
  const home = a.housing.type === "RENT" ? `rents in ${a.housing.city}` : a.housing.type === "OWN" ? "owns a home" : "lives with family";
  return { lifeStage, detail: [h.marital, ...people, home].join(" · ") };
}

/** Emergency-fund months: 3 base + 1 per dependent (max 3) + 3 for irregular income. */
export function efMonths(a: Answers) {
  return 3 + Math.min(dependents(a), 3) + (isIrregular(a) ? 3 : 0);
}

/** The Financial Snapshot: net worth, committed spending, free cash flow, dependency load. */
export function snapshot(a: Answers) {
  const assets = sumPaisa(Object.values(a.savings).map((v) => tk(v ?? 0)));
  const liabilities = sumPaisa(a.debts.map((d) => tk(d.balance)));
  const emis = sumPaisa(a.debts.map((d) => tk(d.emi)));
  const committed = tk(a.housing.rent) + tk(a.household.monthlySupport) + tk(a.obligations.utilities) + tk(a.obligations.other) + emis;
  // Irregular earners plan on their lowest month (the safe baseline).
  const safeBaseline = isIrregular(a) ? tk(a.income.lowestMonth) : tk(a.income.typicalMonth);
  const months = efMonths(a);
  const efTarget = tk(a.obligations.essentials) * BigInt(months);
  const efSaved = tk(a.savings.emergencyFund);
  const efGap = efTarget > efSaved ? efTarget - efSaved : 0n;
  return {
    assets, liabilities, netWorth: assets - liabilities, committed, emis, safeBaseline,
    freeCashFlow: safeBaseline - committed,
    dependents: dependents(a),
    dependencyPercent: percent(tk(a.household.monthlySupport), safeBaseline),
    efMonths: months, efTarget, efSaved, efGap,
    efMonthly: ceilTo(efGap / 12n, 5_000n), // close the gap in 12 months, rounded up to ৳50
  };
}

/** Top priorities, most urgent first: emergency fund → irregular income → costliest debt → goals. */
export function priorities(a: Answers) {
  const s = snapshot(a);
  const list: { title: string; detail: string }[] = [];
  if (s.efGap > 0n) list.push({ title: `Build an ${s.efMonths}-month emergency fund`, detail: `${formatBDT(s.efSaved)} of ${formatBDT(s.efTarget)} · save ${formatBDT(s.efMonthly)} a month` });
  if (isIrregular(a)) list.push({ title: "Plan on your lowest month, not your best", detail: `Budget from a ${formatBDT(s.safeBaseline)} safe baseline; bank the extra` });
  for (const d of [...a.debts].sort((x, y) => y.ratePct - x.ratePct)) {
    if (d.balance <= 0) continue;
    list.push({ title: `Clear the ${d.name.toLowerCase()} at ${d.ratePct}%`, detail: `${formatBDT(tk(d.balance))} left · ${Math.ceil(d.balance / d.emi)} installments of ${formatBDT(tk(d.emi))}` });
  }
  for (const g of a.goals) list.push({ title: `Save for ${g.name.toLowerCase()}`, detail: `${formatBDT(tk(g.amount))} by ${g.by}` });
  if (list.length < 3 && s.freeCashFlow < 0n) list.unshift({ title: "Close the monthly gap", detail: `Committed costs are ${formatBDT(-s.freeCashFlow)} above your safe income` });
  if (list.length === 0) list.push({ title: "Keep tracking every taka", detail: "Your plan gets sharper as the tracker learns your month" });
  return list.slice(0, 3);
}

/** Why the plan changed compared with the previous version (shown as "Re-evaluated just now…"). */
export function reEvaluate(prev: Answers | null, next: Answers): string | null {
  if (!prev) return null;
  const notes: string[] = [];
  const before = classify(prev).lifeStage;
  const after = classify(next).lifeStage;
  if (prev.household.marital !== next.household.marital) notes.push(`marital status ${prev.household.marital} → ${next.household.marital}`);
  if (before !== after) notes.push(`life stage changed from ${before} to ${after}`);
  if (dependents(prev) !== dependents(next) || efMonths(prev) !== efMonths(next)) {
    notes.push(`dependents ${dependents(prev)} → ${dependents(next)}, so your emergency target moved from ${efMonths(prev)} to ${efMonths(next)} months`);
  }
  return notes.length ? `Re-evaluated just now: ${notes.join("; ")}.` : null;
}

/** Side-by-side comparison of two versions. */
export function compare(a: Answers, b: Answers) {
  const sa = snapshot(a);
  const sb = snapshot(b);
  const rows: { field: string; before: string; after: string }[] = [
    { field: "Life stage", before: classify(a).lifeStage, after: classify(b).lifeStage },
    { field: "Dependents", before: String(sa.dependents), after: String(sb.dependents) },
    { field: "Emergency target", before: `${sa.efMonths} months · ${formatBDT(sa.efTarget)}`, after: `${sb.efMonths} months · ${formatBDT(sb.efTarget)}` },
    { field: "Net worth", before: formatBDT(sa.netWorth), after: formatBDT(sb.netWorth) },
    { field: "Committed / month", before: formatBDT(sa.committed), after: formatBDT(sb.committed) },
    { field: "Free cash flow", before: formatBDT(sa.freeCashFlow), after: formatBDT(sb.freeCashFlow) },
  ];
  return rows.map((r) => ({ ...r, changed: r.before !== r.after }));
}

export type { Paisa };
