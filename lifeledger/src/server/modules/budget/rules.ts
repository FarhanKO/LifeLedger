// Budget maths (Member 2 · Nafis): generator, budget-vs-actual, overspend rebalancer, catch-up,
// surplus rule, trade-off and Festival Shield. Pure functions (no database), unit-tested in rules.test.ts.
import { ceilTo, percent, roundTo, sumPaisa, takaToPaisa, type Paisa } from "@/server/core/money";

const HUNDRED: Paisa = 10_000n; // ৳100 in paisa
const ONE: Paisa = 100n; // ৳1 in paisa
const TEN: Paisa = 1_000n; // ৳10 in paisa
export const tk = takaToPaisa; // short name used across the budget module and its tests
const min = (...xs: Paisa[]) => xs.reduce((a, b) => (b < a ? b : a));
const pos = (x: Paisa) => (x > 0n ? x : 0n);

export const GROUPS: Record<number, string> = {
  1: "Fixed obligations", 2: "Essentials", 3: "Emergency savings", 4: "Debt payments", 5: "Goals", 6: "Discretionary",
};

/** Life-stage template (reference data). Percentages are of the safe baseline; shares split discretionary money. */
export type Template = { lifeStage: string; groceriesPct: number; transportPct: number; savingsCapPct: number; eatingOutShare: number; shoppingShare: number; funShare: number };

// ── Income ──

/** Safe baseline = the lowest monthly income of the last six (complete) months; the assessment's answer if there is no history. */
export function safeBaseline(monthlyIncomes: Paisa[], fallback: Paisa): Paisa {
  const months = monthlyIncomes.filter((m) => m > 0n);
  return months.length ? min(...months) : fallback;
}

/**
 * Surplus rule for extra income: emergency fund first (up to what it still needs this month),
 * then half of the rest to goals, and what remains is personal spending.
 */
export function surplusSplit(extra: Paisa, efRoom: Paisa) {
  const ef = min(pos(extra), pos(efRoom));
  const goals = roundTo((pos(extra) - ef) / 2n, HUNDRED);
  return { ef, goals, personal: pos(extra) - ef - goals };
}

/** A seasonal cost becomes a monthly set-aside: ৳3,200 every 3 months → ৳1,067 a month. */
export function setAside(amount: Paisa, months: number): Paisa {
  return ceilTo(amount / BigInt(Math.max(1, months)), ONE);
}

/** Average of a few monthly totals, rounded to ৳100 (used for "last three months of real spending"). */
export function monthlyAverage(totals: Paisa[]): Paisa {
  return totals.length ? roundTo(sumPaisa(totals) / BigInt(totals.length), HUNDRED) : 0n;
}

// ── Generator ──

export type PlanLine = { groupNo: number; name: string; icon: string; kind: "PLAN" | "SET_ASIDE" | "CATCH_UP"; categoryName: string | null; planned: Paisa; locked: boolean; note: string | null };
type Item = { name: string; icon: string; categoryName: string | null; amount: Paisa; locked?: boolean; note?: string };

export type BudgetInput = {
  template: Template;
  safeBaseline: Paisa;
  expectedIncome: Paisa; // a typical month; the extra above the baseline is shared by the surplus rule
  fixed: Item[]; // rent, support to dependents (always planned in full)
  setAsides: Item[]; // seasonal costs as monthly set-asides
  essentials: Item[]; // from the last three months of real spending (or the template when there is none)
  efNeed: Paisa; // what closes the emergency-fund gap in 12 months
  catchUps: Item[]; // overspend recovery from earlier months
  debts: Item[]; // loan installments (contractual: always planned in full)
  savingsBills: Item[]; // savings contracts paid as bills, e.g. a DPS (planned in full under emergency savings)
  funBills: Item[]; // discretionary bills, e.g. a streaming subscription (planned in full before the split)
  goals: Item[]; // monthly need of each goal
  guardrail: string | null; // festival name → lock next month's rent, utilities and groceries
};

/**
 * Build the month in the requirement's priority order — fixed obligations, essentials, emergency savings,
 * debt, goals, discretionary — on the SAFE baseline. Fixed costs, essentials and installments are planned
 * in full; emergency saving and goals get what is left (saving capped by the template so the month stays
 * livable), and discretionary gets the rest, split by the template's shares. The extra of a typical month
 * above the baseline is then shared by the surplus rule.
 */
export function generatePlan(i: BudgetInput): PlanLine[] {
  const lines: PlanLine[] = [];
  let left = i.safeBaseline;
  const take = (want: Paisa) => {
    const got = min(pos(want), pos(left));
    left -= got;
    return got;
  };
  const add = (groupNo: number, it: Item, planned: Paisa, kind: PlanLine["kind"] = "PLAN") => {
    lines.push({ groupNo, name: it.name, icon: it.icon, kind, categoryName: it.categoryName, planned, locked: it.locked ?? false, note: it.note ?? null });
  };
  const full = (want: Paisa) => {
    left -= want; // contractual: planned even if it goes past the baseline
    return want;
  };
  const some = (items: Item[]) => items.filter((x) => x.amount > 0n);

  for (const f of some(i.fixed)) add(1, { ...f, locked: true }, full(f.amount));
  for (const s of some(i.setAsides)) add(1, { ...s, locked: true }, full(s.amount), "SET_ASIDE");
  for (const e of some(i.essentials)) add(2, e, full(e.amount));
  for (const c of some(i.catchUps)) add(3, { ...c, locked: true }, full(c.amount), "CATCH_UP");
  for (const s of some(i.savingsBills)) add(3, { ...s, locked: true }, full(s.amount));
  for (const d of some(i.debts)) add(4, { ...d, locked: true }, full(d.amount));
  for (const b of some(i.funBills)) add(6, b, full(b.amount));
  // If needs and contracts are above the safe baseline, the typical extra covers that first.
  let extra = i.expectedIncome - i.safeBaseline;
  if (left < 0n && extra > 0n) {
    const cover = min(-left, extra);
    left += cover;
    extra -= cover;
  }
  // Emergency saving and goals only get what is left (they may start at ৳0 and be filled by the surplus rule).
  const efCap = roundTo((i.safeBaseline * BigInt(i.template.savingsCapPct)) / 100n, HUNDRED);
  if (i.efNeed > 0n) add(3, { name: "Emergency fund", icon: "shield", categoryName: "Emergency fund", amount: 0n }, take(min(i.efNeed, efCap)));
  for (const g of some(i.goals)) add(5, g, take(g.amount));

  // Surplus rule on the typical extra: emergency fund (up to its need) → half to goals → the rest is personal.
  const ef = lines.find((l) => l.groupNo === 3 && l.kind === "PLAN" && l.name === "Emergency fund");
  const split = surplusSplit(extra, ef ? i.efNeed - ef.planned : 0n);
  if (ef) ef.planned += split.ef;
  const goal = lines.find((l) => l.groupNo === 5);
  if (goal) goal.planned += split.goals;

  // Discretionary: what is left of the baseline + the personal share, split by the template's shares
  // (the last line takes the rounding remainder so nothing is lost).
  const rest = pos(left) + split.personal + (goal ? 0n : split.goals) + (ef ? 0n : split.ef);
  const t = i.template;
  const fun = [
    { name: "Eating out", icon: "utensils", categoryName: "Eating out", share: t.eatingOutShare },
    { name: "Shopping", icon: "shirt", categoryName: "Clothing", share: t.shoppingShare },
    { name: "Family & fun", icon: "heart", categoryName: "Entertainment", share: t.funShare },
  ];
  const amounts = spread(rest, fun.map((f) => f.share));
  fun.forEach((f, n) => add(6, { ...f, amount: amounts[n] }, amounts[n]));

  if (i.guardrail) {
    for (const l of lines) {
      if (["Rent", "Utilities", "Groceries"].includes(l.categoryName ?? "")) {
        l.locked = true;
        l.note = `Hangover guardrail after ${i.guardrail}`;
      }
    }
  }
  return lines;
}

// ── Budget versus actual (spending comes from the tracker) ──

export type StoredLine = { id: string; groupNo: number; name: string; kind: string; categoryName: string | null; planned: Paisa; locked: boolean; sortOrder: number };
export type LiveLine = StoredLine & { spent: Paisa };

/**
 * Put each tracker category's spending on the first line that tracks it. Spending in a category
 * no line tracks is "unplanned" (it still counts as overspending).
 */
export function withActuals(lines: StoredLine[], spentByCategory: Record<string, Paisa>) {
  const claimed = new Set<string>();
  const live: LiveLine[] = [...lines]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => {
      const c = l.categoryName;
      if (!c || claimed.has(c)) return { ...l, spent: 0n };
      claimed.add(c);
      return { ...l, spent: spentByCategory[c] ?? 0n };
    });
  const unplanned = Object.entries(spentByCategory)
    .filter(([c, amount]) => !claimed.has(c) && amount > 0n)
    .map(([category, amount]) => ({ category, amount }));
  return { lines: live, unplanned };
}

/**
 * "over" | "met" | "progress" for the progress bar. Set-asides are reserved money, never overspent,
 * and saving more than planned (emergency fund, goals) is "met", not overspending.
 */
export function lineState(l: LiveLine): "over" | "met" | "progress" | "reserved" {
  if (l.kind !== "PLAN") return "reserved";
  const saving = l.groupNo === 3 || l.groupNo === 5;
  if (l.spent > l.planned) return saving ? "met" : "over";
  return l.spent === l.planned && l.planned > 0n ? "met" : "progress";
}

/** Share an amount by weights; the last part takes the rounding remainder so the total is exact. */
export function spread(total: Paisa, weights: number[]): Paisa[] {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (sum <= 0) return weights.map((_, n) => (n === 0 ? total : 0n));
  let given = 0n;
  return weights.map((w, n) => {
    const part = n === weights.length - 1 ? total - given : ((total * BigInt(Math.round(w * 1000))) / BigInt(Math.round(sum * 1000)) / HUNDRED) * HUNDRED;
    given += part;
    return part;
  });
}

export function totals(lines: LiveLine[], unplanned: Paisa = 0n) {
  const planned = sumPaisa(lines.map((l) => l.planned));
  const spent = sumPaisa(lines.map((l) => l.spent)) + unplanned;
  const over = sumPaisa(lines.filter((l) => lineState(l) === "over").map((l) => l.spent - l.planned)) + unplanned;
  return { planned, spent, over, spentPercent: percent(spent, planned) };
}

/** Day-to-day room: what is left on unlocked essentials and discretionary lines. */
function flexibleRoom(lines: LiveLine[]) {
  return sumPaisa(lines.filter((l) => l.kind === "PLAN" && !l.locked && (l.groupNo === 2 || l.groupNo === 6)).map((l) => pos(l.planned - l.spent)));
}

/** Daily allowance = remaining day-to-day budget ÷ days left in the month. */
export function dailyAllowance(lines: LiveLine[], daysLeft: number): Paisa {
  if (daysLeft <= 0) return 0n;
  return roundTo(flexibleRoom(lines) / BigInt(daysLeft), ONE);
}

/**
 * Overspend rebalancer. Covers the overspending by trimming flexible lines that still have room —
 * discretionary first, then goals — never a locked line or an essential, and never more than maxCutPct
 * (10–20%) of a line. Overspent lines are raised to what was spent. What can't be covered is recovered
 * by extra saving over the next months (a catch-up plan).
 */
export function rebalance(lines: LiveLine[], daysLeft: number, maxCutPct: number, unplanned: Paisa = 0n) {
  const { over } = totals(lines, unplanned);
  let need = over;
  const cuts: { id: string; name: string; cut: Paisa }[] = [];
  for (const group of [6, 5]) {
    const candidates = lines
      .filter((l) => l.groupNo === group && l.kind === "PLAN" && !l.locked && l.planned > l.spent)
      .sort((a, b) => b.sortOrder - a.sortOrder);
    for (const l of candidates) {
      if (need <= 0n) break;
      const cut = min(l.planned - l.spent, (l.planned * BigInt(maxCutPct)) / 100n, need);
      if (cut > 0n) {
        cuts.push({ id: l.id, name: l.name, cut });
        need -= cut;
      }
    }
  }
  const raises = lines.filter((l) => lineState(l) === "over").map((l) => ({ id: l.id, name: l.name, to: l.spent }));
  // After the cuts, the trimmed lines have less room, so the daily allowance shrinks.
  const trimmed = lines.map((l) => {
    const c = cuts.find((x) => x.id === l.id);
    return c ? { ...l, planned: l.planned - c.cut } : l;
  });
  return {
    over, cuts, raises, covered: over - need, uncovered: need,
    dailyBefore: dailyAllowance(lines, daysLeft), dailyAfter: dailyAllowance(trimmed, daysLeft),
  };
}

/** Catch-up: an overspend recovered by slightly higher saving over 1–3 months (৳6,000 → ৳2,000 × 3). */
export function catchUp(total: Paisa, months: number) {
  const m = Math.min(3, Math.max(1, months));
  return { months: m, perMonth: ceilTo(total / BigInt(m), HUNDRED) };
}

/**
 * Trade-off: how long the emergency-fund gap takes to close with and without a monthly cut.
 * ৳60,000 gap at ৳5,000 a month = 12 months; cut eating out by ৳1,500 → ৳6,500 a month ≈ 9 months.
 */
export function tradeOff(gap: Paisa, monthlySaving: Paisa, cut: Paisa) {
  const months = (save: Paisa) => (save > 0n ? Math.max(1, Math.round(Number(gap) / Number(save))) : null);
  const now = months(monthlySaving);
  const withCut = months(monthlySaving + cut);
  return { monthsNow: now, monthsWithCut: withCut, monthsSooner: now !== null && withCut !== null ? now - withCut : null };
}

// ── Money flow: the month in 3 steps (pay yourself first → pay what must be paid → 4 weekly envelopes) ──

export type FlowStep = "save" | "must" | "envelope";

/**
 * Which of the 3 steps a plan line belongs to:
 * 1 save     — emergency fund, savings contracts, catch-ups and goals (groups 3 and 5): moved away first, on payday;
 * 2 must     — fixed obligations, set-asides, debt and anything locked: paid as soon as it is due;
 * 3 envelope — everything else (day-to-day essentials and fun): lived on from 4 weekly envelopes.
 */
export function flowStep(l: { groupNo: number; kind: string; locked: boolean }): FlowStep {
  if (l.groupNo === 3 || l.groupNo === 5) return "save";
  if (l.locked || l.kind !== "PLAN" || l.groupNo === 1 || l.groupNo === 4) return "must";
  return "envelope";
}

/** The 4 envelopes of a month: days 1–7, 8–14, 15–21 and 22 to the month's end (7–10 days). */
export function envelopeWeeks(daysInMonth: number) {
  return [1, 8, 15, 22].map((from, i) => ({ n: i + 1, from, to: i === 3 ? daysInMonth : from + 6 }));
}

/**
 * Share the envelope money by days (rounded to ৳10, the last envelope takes the remainder) and compare each
 * envelope with what was spent on its days. Envelopes never borrow from each other: an overspent week stays
 * red and the next week keeps its full amount (unlike the daily allowance, which shrinks every later day).
 * `todayDay` = today's day of the month (0 before the month starts, 99 after it ends).
 */
export function envelopes(total: Paisa, daysInMonth: number, spent: Paisa[], todayDay: number) {
  let given = 0n;
  return envelopeWeeks(daysInMonth).map((w, i) => {
    const planned = i === 3 ? total - given : roundTo((total * BigInt(w.to - w.from + 1)) / BigInt(daysInMonth), TEN);
    given += planned;
    const used = spent[i] ?? 0n;
    const state: "done" | "now" | "next" = todayDay > w.to ? "done" : todayDay >= w.from ? "now" : "next";
    return { ...w, planned, spent: used, left: pos(planned - used), over: pos(used - planned), state };
  });
}

/**
 * Pay yourself first — safely: move what is still planned for savings, but never the money that this month's
 * unpaid must-pays need (wallets − must-pays still due). With irregular income, saving first must not leave rent unpaid.
 */
export function saveNow(savingsLeft: Paisa, walletTotal: Paisa, mustLeft: Paisa): Paisa {
  return min(pos(savingsLeft), pos(walletTotal - mustLeft));
}

// ── Festival Shield ──

export type Share = { label: string; percent: number; color: string };

/** How the ring-fenced vault is split across the festival's cost components. */
export function festivalPlan(vault: Paisa, shares: Share[]) {
  return shares.map((s) => ({ ...s, amount: (vault * BigInt(s.percent)) / 100n }));
}

/**
 * Hangover guardrail: next month's rent, utilities and grocery baseline are locked, so topping up the
 * festival vault from regular money must leave at least that much in the wallets.
 */
export function canTopUp(walletTotal: Paisa, amount: Paisa, guardrail: Paisa) {
  const free = pos(walletTotal - guardrail);
  return { ok: amount <= free, free };
}

/**
 * Which size template suits a festival, from its name: every size lists keywords ("eid" → Big, "birthday" → Small).
 * When several sizes match ("Durga Puja" has "puja" and "durga") the biggest wins — better to plan too much than too little.
 * No match → the middle size. Sizes come in order, smallest first. Runs in the browser too, as the user types.
 */
export function recommendSize<T extends { name: string; keywords: string[] }>(festivalName: string, sizes: T[]): T | null {
  const name = festivalName.toLowerCase().replace(/[-_]/g, " ");
  const matched = sizes.filter((s) => s.keywords.some((k) => name.includes(k.toLowerCase())));
  return matched.at(-1) ?? sizes[Math.floor((sizes.length - 1) / 2)] ?? null;
}

/** Typical cost of a festival of this size: budgetPct % of one month's safe baseline, rounded to ৳500. */
export function typicalFestivalCost(safeBaseline: Paisa, budgetPct: number): Paisa {
  return roundTo((safeBaseline * BigInt(budgetPct)) / 100n, takaToPaisa(500));
}

/** Which festival a bonus belongs to: the first one on or after the day it was received. */
export function festivalForDay<T extends { date: Date }>(festivals: T[], day: Date): T | null {
  return [...festivals].sort((a, b) => a.date.getTime() - b.date.getTime()).find((f) => f.date >= day) ?? null;
}
