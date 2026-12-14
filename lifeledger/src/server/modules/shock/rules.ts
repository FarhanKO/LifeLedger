// Financial Shock Simulator & Recovery Planner (Member 3 · Taufiqur). Pure maths, unit-tested.
// Screen example: ৳1,39,110 liquid, ৳45,000 income, ৳33,500 essentials, bills and EMIs; contract ends in
// month 1 for 4 months (৳30,000 severance) and a ৳80,000 hospital bill in month 3 (40% insured)
// → lowest balance −৳12,890 in month 4, total shortfall ৳14,280, end of year ৳79,110.
import { formatBDT, roundTo, sumPaisa, type Paisa } from "@/server/core/money";

export type Shock =
  | { type: "JOB_LOSS"; startMonth: number; months: number; severance: number }
  | { type: "INCOME_CUT"; startMonth: number; months: number; percent: number }
  | { type: "MEDICAL"; month: number; bill: number; insurancePct: number }
  | { type: "REPAIR"; month: number; cost: number }
  | { type: "DEPENDENT"; startMonth: number; monthlyCost: number };

export type SimInput = {
  liquid: Paisa; // wallets + emergency fund today
  baseline: Paisa; // safe monthly income
  needs: { label: string; amount: Paisa }[]; // monthly essentials, bills and loan EMIs (from the assessment)
  safeZone: Paisa; // one month of essentials: below this, goal contributions pause
  shocks: Shock[];
  months?: number;
};

const tk = (n: number) => BigInt(Math.round(n * 100));
const SHOCK_LABEL = { JOB_LOSS: "Job loss", INCOME_CUT: "Income cut", MEDICAL: "Medical", REPAIR: "Repairs", DEPENDENT: "New dependent" } as const;

/** Month-by-month cash flow for 12 months (month 1 = next month). */
export function simulate(i: SimInput) {
  const months = i.months ?? 12;
  const spend = sumPaisa(i.needs.map((n) => n.amount));
  let balance = i.liquid;
  const rows: { month: number; income: Paisa; expenses: Paisa; balance: Paisa }[] = [];
  const cost = { JOB_LOSS: 0n, INCOME_CUT: 0n, MEDICAL: 0n, REPAIR: 0n, DEPENDENT: 0n }; // what each shock type costs in total

  for (let m = 1; m <= months; m++) {
    let income = i.baseline;
    let expenses = spend;
    for (const s of i.shocks) {
      if (s.type === "JOB_LOSS" && m >= s.startMonth && m < s.startMonth + s.months) {
        income -= i.baseline;
        cost.JOB_LOSS += i.baseline;
        if (m === s.startMonth) { income += tk(s.severance); cost.JOB_LOSS -= tk(s.severance); }
      }
      if (s.type === "INCOME_CUT" && m >= s.startMonth && m < s.startMonth + s.months) {
        const cut = (i.baseline * BigInt(s.percent)) / 100n;
        income -= cut;
        cost.INCOME_CUT += cut;
      }
      if (s.type === "MEDICAL" && m === s.month) {
        const own = (tk(s.bill) * BigInt(100 - s.insurancePct)) / 100n; // the part insurance doesn't pay
        expenses += own;
        cost.MEDICAL += own;
      }
      if (s.type === "REPAIR" && m === s.month) { expenses += tk(s.cost); cost.REPAIR += tk(s.cost); }
      if (s.type === "DEPENDENT" && m >= s.startMonth) { expenses += tk(s.monthlyCost); cost.DEPENDENT += tk(s.monthlyCost); }
    }
    if (income < 0n) income = 0n;
    balance += income - expenses;
    rows.push({ month: m, income, expenses, balance });
  }

  const lowest = rows.reduce((a, r) => (r.balance < a.balance ? r : a), rows[0]);
  const cashOut = rows.find((r) => r.balance < 0n) ?? null;
  const below = rows.filter((r) => r.balance < 0n);
  const shortfall = sumPaisa(below.map((r) => -r.balance));
  // Runway: months until the money runs out (the part-month interpolated).
  let runway = months;
  if (cashOut) {
    const before = cashOut.month === 1 ? i.liquid : rows[cashOut.month - 2].balance;
    const drop = before - cashOut.balance;
    runway = cashOut.month - 1 + (drop > 0n ? Number(before) / Number(drop) : 0);
  }
  // Goal contributions pause in every month the balance is under the safe zone.
  const pausedMonths = rows.filter((r) => r.balance < i.safeZone).length;
  const end = rows[rows.length - 1].balance;

  // Waterfall: how income, each part of normal spending and each shock move the balance.
  const shockTypes = (Object.keys(cost) as (keyof typeof cost)[]).filter((k) => cost[k] !== 0n);
  const waterfall = [
    { label: "Start", value: i.liquid, kind: "total" as const },
    { label: "Income", value: i.baseline * BigInt(months), kind: "up" as const },
    ...shockTypes.filter((k) => k === "JOB_LOSS" || k === "INCOME_CUT").map((k) => ({ label: SHOCK_LABEL[k], value: -cost[k], kind: "down" as const })),
    ...i.needs.filter((n) => n.amount > 0n).map((n) => ({ label: n.label, value: -(n.amount * BigInt(months)), kind: "spend" as const })), // normal spending
    ...shockTypes.filter((k) => k !== "JOB_LOSS" && k !== "INCOME_CUT").map((k) => ({ label: SHOCK_LABEL[k], value: -cost[k], kind: "down" as const })),
    { label: "End", value: end, kind: "total" as const },
  ];

  // Category impact: the year's money pressure by category (normal spending + income lost + shock costs).
  const impact = [
    ...i.needs.map((n) => ({ label: n.label, amount: n.amount * BigInt(months), shock: false })),
    ...shockTypes.map((k) => ({ label: k === "JOB_LOSS" || k === "INCOME_CUT" ? `${SHOCK_LABEL[k]} · income lost` : SHOCK_LABEL[k], amount: cost[k], shock: true })),
  ].filter((c) => c.amount > 0n);
  const impactTotal = sumPaisa(impact.map((c) => c.amount));
  const categoryImpact = impact
    .sort((a, b) => (b.amount > a.amount ? 1 : -1))
    .map((c) => ({ ...c, percent: impactTotal > 0n ? Math.round((Number(c.amount) / Number(impactTotal)) * 100) : 0 }));

  return {
    rows, lowest, cashOut, shortfall, end, pausedMonths, waterfall, categoryImpact,
    shortfallMonths: below.map((r) => r.month),
    runwayBefore: spend > 0n ? Math.round((Number(i.liquid) / Number(spend)) * 10) / 10 : null,
    runwayAfter: Math.round(runway * 10) / 10,
  };
}

/** Sensitivity: rerun with one input changed to show which factor matters most. */
export function sensitivity(i: SimInput) {
  const base = simulate(i);
  const out: { label: string; value: string }[] = [];
  const job = i.shocks.find((s) => s.type === "JOB_LOSS");
  if (job && job.type === "JOB_LOSS") {
    const longer = simulate({ ...i, shocks: i.shocks.map((s) => (s === job ? { ...job, months: job.months + 1 } : s)) });
    const shift = base.cashOut && longer.cashOut ? base.cashOut.month - longer.cashOut.month : 0;
    const value = shift > 0 ? `Cash-out moves ${shift} month${shift > 1 ? "s" : ""} sooner` : `Lowest balance falls by ${formatBDT(base.lowest.balance - longer.lowest.balance)}`;
    out.push({ label: "Each extra month of job loss", value });
  }
  const cut = i.shocks.find((s) => s.type === "INCOME_CUT");
  if (cut && cut.type === "INCOME_CUT" && cut.percent <= 90) {
    const deeper = simulate({ ...i, shocks: i.shocks.map((s) => (s === cut ? { ...cut, percent: cut.percent + 10 } : s)) });
    out.push({ label: `Income cut ${cut.percent}% → ${cut.percent + 10}%`, value: `Lowest balance falls by ${formatBDT(base.lowest.balance - deeper.lowest.balance)}` });
  }
  const med = i.shocks.find((s) => s.type === "MEDICAL");
  if (med && med.type === "MEDICAL" && med.insurancePct <= 60) {
    const better = simulate({ ...i, shocks: i.shocks.map((s) => (s === med ? { ...med, insurancePct: med.insurancePct + 40 } : s)) });
    out.push({ label: `Insurance ${med.insurancePct}% → ${med.insurancePct + 40}%`, value: `Lowest balance improves by ${formatBDT(better.lowest.balance - base.lowest.balance)}` });
  }
  return out;
}

// ── Goals and the emergency fund ──

/**
 * Each goal is delayed by the months its contributions pause (balance under the safe zone).
 * The emergency fund is delayed by the months of saving needed to refill what the shock used.
 */
export function goalImpact(goals: string[], pausedMonths: number, fund: { saved: Paisa; used: Paisa; monthly: Paisa }) {
  const out = goals.filter(() => pausedMonths > 0).map((name) => ({ name, months: pausedMonths }));
  const used = fund.used < fund.saved ? fund.used : fund.saved;
  if (used > 0n && fund.monthly > 0n) out.push({ name: "Emergency fund", months: Number((used + fund.monthly - 1n) / fund.monthly) });
  return out;
}

// ── Recovery Planner ──

/** The requirement's tiers: 1 survival (food, rent, utilities, medicine) · 2 income & credit · 3 deferrable. */
const TIER1 = ["Rent", "Groceries", "Utilities", "Health", "Family support"];
const TIER2 = ["Transport", "Loan EMI", "Mobile recharge", "Insurance", "Education"];
const PAUSE = ["Emergency fund", "Goal contribution", "Transfer", "Subscriptions"]; // Tier 3 that stops completely
const KEEP_PCT = 15n; // other Tier 3 spending keeps 15% (to the nearest ৳100)

export type Payment = { id: string; source: "LINE" | "BILL"; name: string; categoryName: string | null; kind?: string; amount: Paisa; locked: boolean };
export type Action = "KEEP" | "RESCHEDULE" | "PAUSE" | "REDUCE";

export function tierOf(p: Pick<Payment, "categoryName" | "kind">): 1 | 2 | 3 {
  if (p.kind === "CATCH_UP") return 3;
  if (p.kind === "SET_ASIDE") return 2; // seasonal bills (insurance, fees)
  if (TIER1.includes(p.categoryName ?? "")) return 1;
  if (TIER2.includes(p.categoryName ?? "")) return 2;
  return 3;
}

/** Rank every monthly payment into tiers and suggest the cuts, Tier 3 first. Locked (non-negotiable) lines are kept. */
export function recoveryPlan(payments: Payment[]) {
  const items = payments
    .filter((p) => p.amount > 0n)
    .map((p) => {
      const tier = tierOf(p);
      let action: Action = "KEEP";
      let keep = p.amount;
      if (tier === 2 && p.categoryName === "Loan EMI") action = "RESCHEDULE";
      if (tier === 3 && !p.locked) {
        const pause = p.source === "BILL" || p.kind === "CATCH_UP" || PAUSE.includes(p.categoryName ?? ""); // a bill can only be paused, not shrunk
        action = pause ? "PAUSE" : "REDUCE";
        keep = pause ? 0n : roundTo((p.amount * KEEP_PCT) / 100n, 10_000n);
      }
      return { ...p, tier, action, keep, freed: p.amount - keep };
    });
  const byTier = (t: number) => items.filter((x) => x.tier === t);
  return {
    items,
    tiers: [1, 2, 3].map((t) => ({ tier: t, items: byTier(t), total: sumPaisa(byTier(t).map((x) => x.amount)) })),
    freed: sumPaisa(items.map((x) => x.freed)),
    cuts: items.filter((x) => x.freed > 0n),
  };
}

/**
 * One paused or trimmed payment, saved on the recovery plan so it can be put back (amounts in taka).
 * `keep` is what the emergency budget left it at; plans saved before it existed only know the old amount.
 */
export type SavedItem = { source: "LINE" | "BILL"; id: string; name: string; planned: number; keep?: number };

/** What Recovery Mode changed, one row per item: the normal amount and the amount while the plan is on (null = not known). */
export function recoveryChanges(saved: SavedItem[]) {
  return saved.map((s) => {
    const during = s.keep ?? (s.source === "BILL" ? 0 : null); // a bill can only be paused
    return { name: s.name, where: s.source === "BILL" ? ("Bill" as const) : ("Budget" as const), before: s.planned, during, paused: during === 0 };
  });
}

/** A four-week checklist built from the suggested cuts and the shocks. */
export function weeklyChecklist(plan: ReturnType<typeof recoveryPlan>, shocks: Shock[], preShockText: string) {
  const tasks: { week: number; title: string }[] = [];
  for (const c of plan.cuts.filter((x) => x.action === "PAUSE")) {
    tasks.push({ week: 1, title: c.categoryName === "Subscriptions" ? `Cancel ${c.name} (${formatBDT(c.amount)} a month)` : `Pause ${c.name} (${formatBDT(c.amount)} a month)` });
  }
  for (const r of plan.items.filter((x) => x.action === "RESCHEDULE")) {
    tasks.push({ week: 1, title: `Ask your lender to reschedule the ${r.name} (${formatBDT(r.amount)} a month)` });
  }
  for (const c of plan.cuts.filter((x) => x.action === "REDUCE")) {
    tasks.push({ week: 2, title: `Keep ${c.name.toLowerCase()} under ${formatBDT(c.keep)} this month` });
  }
  if (shocks.some((s) => s.type === "MEDICAL")) tasks.push({ week: 2, title: "Send the hospital bills to your insurer for the claim" });
  if (shocks.some((s) => s.type === "JOB_LOSS")) tasks.push({ week: 2, title: "Get your severance and final pay confirmed in writing" });
  if (shocks.some((s) => s.type === "JOB_LOSS" || s.type === "INCOME_CUT")) tasks.push({ week: 3, title: "Line up new income: update your profile and contact three past clients" });
  tasks.push({ week: 3, title: "Check this week's spending against the emergency budget" });
  tasks.push({ week: 4, title: `Review your savings — the goal is to get back to ${preShockText}` });
  tasks.push({ week: 4, title: "Still short? Use the Emergency Help Directory or book a counsellor" });
  return tasks;
}

/**
 * Recovery progress: savings dipped to `lowest` after Recovery Mode started at `pre`.
 * Recovered = they dipped and are now back at the pre-shock level → the normal plan can be restored.
 */
export function recoveryProgress(pre: Paisa, lowest: Paisa, current: Paisa) {
  const dipped = lowest < pre;
  const recovered = dipped && current >= pre;
  const percent = !dipped ? 0 : recovered ? 100 : Math.max(0, Math.round((Number(current - lowest) / Number(pre - lowest)) * 100));
  return { dipped, recovered, percent, toGo: current >= pre ? 0n : pre - current };
}
