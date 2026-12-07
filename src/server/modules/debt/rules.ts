// Debt Manager, Dhar-Dena (IOU) ledger and Lending Trust Score maths (Member 1 · Farhan). Pure functions, unit-tested.
// FR example: a ৳60,000 card at 24% paid at ৳3,000 a month; adding ৳2,000 clears it about a year sooner
// and saves around ৳8,000 in interest.
import { formatBDT, percent, sumPaisa, type Paisa } from "@/server/core/money";

// ── Interest and amortization ──

/** One month's interest: balance × yearly rate ÷ 12. rateBps is basis points (24% = 2400), so ÷ (10,000 × 12). */
export function monthInterest(balance: Paisa, rateBps: number): Paisa {
  return (balance * BigInt(rateBps) + 60_000n) / 120_000n; // + half of the divisor rounds to the nearest paisa
}

export type ScheduleRow = { month: number; payment: Paisa; interest: Paisa; principal: Paisa; balance: Paisa };

/** Month-by-month schedule: each installment pays the month's interest first, the rest lowers the balance. */
export function amortize(balance: Paisa, rateBps: number, payment: Paisa, maxMonths = 600) {
  const rows: ScheduleRow[] = [];
  let left = balance;
  for (let month = 1; left > 0n && month <= maxMonths; month++) {
    const interest = monthInterest(left, rateBps);
    if (payment <= interest) break; // the installment never even covers the interest
    const pay = left + interest < payment ? left + interest : payment; // the last installment is smaller
    const principal = pay - interest;
    left -= principal;
    rows.push({ month, payment: pay, interest, principal, balance: left });
  }
  return { rows, paysOff: left === 0n, months: rows.length, totalInterest: sumPaisa(rows.map((r) => r.interest)) };
}

/** How a payment splits: an installment pays this month's interest first; an extra payment is all principal. */
export function splitPayment(balance: Paisa, rateBps: number, amount: Paisa, extra: boolean) {
  const interestDue = extra ? 0n : monthInterest(balance, rateBps);
  const interest = amount < interestDue ? amount : interestDue;
  let principal = amount - interest;
  if (principal > balance) principal = balance; // can't repay more than is owed
  return { interest, principal };
}

// ── Repayment strategies ──

export type Strategy = "AVALANCHE" | "SNOWBALL" | "CUSTOM";
export type StrategyDebt = { id: string; name: string; balance: Paisa; rateBps: number; installment: Paisa; customOrder: number };

/** Avalanche = highest interest first · Snowball = smallest balance first · Custom = the user's own order. */
export function strategyOrder(debts: StrategyDebt[], strategy: Strategy): StrategyDebt[] {
  const list = [...debts];
  if (strategy === "AVALANCHE") return list.sort((a, b) => b.rateBps - a.rateBps || Number(a.balance - b.balance));
  if (strategy === "SNOWBALL") return list.sort((a, b) => Number(a.balance - b.balance) || b.rateBps - a.rateBps);
  return list.sort((a, b) => a.customOrder - b.customOrder);
}

/**
 * Pay all debts together for as long as it takes. Every month: interest is added, each debt gets its installment,
 * and the extra amount — plus the installments of debts already cleared — goes to the first unpaid debt in strategy order.
 */
export function simulate(debts: StrategyDebt[], strategy: Strategy, extra: Paisa, maxMonths = 600) {
  const ordered = strategyOrder(debts, strategy);
  const balance = new Map(ordered.map((d) => [d.id, d.balance]));
  const paidOffIn = new Map<string, number>();
  const monthlyBudget = sumPaisa(ordered.map((d) => d.installment)) + extra; // the total paid each month stays the same
  let totalInterest = 0n;
  let month = 0;
  const open = () => ordered.filter((d) => balance.get(d.id)! > 0n);
  const path: Paisa[] = [sumPaisa(ordered.map((d) => d.balance))]; // total owed at the start of each month (for the chart)

  while (open().length > 0 && month < maxMonths) {
    month++;
    for (const d of open()) {
      const i = monthInterest(balance.get(d.id)!, d.rateBps);
      balance.set(d.id, balance.get(d.id)! + i);
      totalInterest += i;
    }
    let pool = monthlyBudget;
    for (const d of open()) {
      const b = balance.get(d.id)!;
      const pay = [b, d.installment, pool].reduce((a, c) => (c < a ? c : a));
      balance.set(d.id, b - pay);
      pool -= pay;
    }
    for (const d of open()) {
      if (pool <= 0n) break;
      const b = balance.get(d.id)!;
      const pay = b < pool ? b : pool;
      balance.set(d.id, b - pay);
      pool -= pay;
    }
    for (const d of ordered) if (balance.get(d.id) === 0n && !paidOffIn.has(d.id)) paidOffIn.set(d.id, month);
    path.push(sumPaisa([...balance.values()]));
    if (pool === monthlyBudget) break; // nothing could be paid (only possible when the budget is 0)
  }
  const paysOff = open().length === 0;
  return {
    strategy,
    order: ordered.map((d) => ({ id: d.id, name: d.name, paidOffMonth: paidOffIn.get(d.id) ?? null })),
    months: month,
    paysOff,
    totalInterest,
    path,
  };
}

/** Baseline (installments only) vs with an extra monthly amount: months sooner and interest saved. */
export function extraPaymentEffect(debts: StrategyDebt[], strategy: Strategy, extra: Paisa) {
  const base = simulate(debts, strategy, 0n);
  const withExtra = simulate(debts, strategy, extra);
  return { base, withExtra, monthsSooner: base.months - withExtra.months, interestSaved: base.totalInterest - withExtra.totalInterest };
}

/** Debt-to-income: formal monthly installments as a % of income (peer IOU debt is never included). */
export function debtToIncome(formalInstallments: Paisa, monthlyIncome: Paisa): number {
  return percent(formalInstallments, monthlyIncome);
}

// ── Lending Trust Score (0–100) ──

export type PeerLoan = { amount: Paisa; repaid: Paisa; startedOn: Date; dueOn: Date; settledOn: Date | null };

const DAY = 24 * 3600 * 1000;
const OUTSTANDING_SCALE = 2_000_000n; // ৳20,000 still owed takes all 15 "outstanding" points away

/**
 * Trust score from five factors (weights in brackets): on-time repayment rate (40), average days late (20),
 * number of loans repaid (10), amount still outstanding (15) and how often they borrow (15).
 * A loan counts as late if it was repaid after its due date or is still open past it.
 */
export function trustScore(loans: PeerLoan[], today: Date) {
  if (loans.length === 0) return { score: 50, level: "No history" as const, factors: [] as { label: string; weight: number; points: number; detail: string }[] };
  const judged = loans
    .map((l) => {
      const end = l.settledOn ?? (today > l.dueOn ? today : null); // still open and not yet due → not judged
      return end ? { daysLate: Math.max(0, Math.round((end.getTime() - l.dueOn.getTime()) / DAY)) } : null;
    })
    .filter((x): x is { daysLate: number } => x !== null);
  const onTimeRate = judged.length ? judged.filter((j) => j.daysLate === 0).length / judged.length : 0.5;
  const avgLate = judged.length ? judged.reduce((s, j) => s + j.daysLate, 0) / judged.length : 0;
  const repaidCount = loans.filter((l) => l.settledOn).length;
  const outstanding = sumPaisa(loans.filter((l) => !l.settledOn).map((l) => l.amount - l.repaid));
  const recent = loans.filter((l) => today.getTime() - l.startedOn.getTime() <= 180 * DAY).length;

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const factors = [
    { label: "On-time repayment", weight: 40, points: round1(40 * onTimeRate), detail: `${Math.round(onTimeRate * 100)}% on time` },
    { label: "Average days late", weight: 20, points: round1(20 * Math.max(0, 1 - avgLate / 30)), detail: `${Math.round(avgLate)} days` },
    { label: "Loans repaid", weight: 10, points: round1(10 * Math.min(repaidCount, 5) / 5), detail: `${repaidCount} repaid` },
    { label: "Still outstanding", weight: 15, points: round1(15 * Math.max(0, 1 - Number(outstanding) / Number(OUTSTANDING_SCALE))), detail: `${formatBDT(outstanding)} owed` },
    { label: "Borrowing frequency", weight: 15, points: [15, 15, 10, 5][recent] ?? 0, detail: `${recent} in 6 months` },
  ];
  const score = Math.round(factors.reduce((s, f) => s + f.points, 0));
  return { score, level: trustLevel(score), factors };
}

export function trustLevel(score: number): "Reliable" | "Fair" | "Risky" {
  return score >= 75 ? "Reliable" : score >= 50 ? "Fair" : "Risky";
}

/**
 * Safe-to-lend limit: at most half of a normal month's surplus, and never more than the wallets hold after
 * the bills due soon and an essentials buffer (the emergency fund is not in the wallets, so it is never touched).
 * Then scaled by trust: Reliable 100% · Fair or no history 50% · Risky 25%. Rounded down to ৳100.
 */
export function safeToLend(x: { avgSurplus: Paisa; wallets: Paisa; billsDue: Paisa; essentials: Paisa; score: number }) {
  const fromSurplus = x.avgSurplus > 0n ? x.avgSurplus / 2n : 0n;
  const spare = x.wallets - x.billsDue - x.essentials;
  const fromCash = spare > 0n ? spare : 0n;
  const base = fromSurplus < fromCash ? fromSurplus : fromCash;
  const factor = x.score >= 75 ? 100n : x.score >= 50 ? 50n : 25n;
  const limit = ((base * factor) / 100n / 10_000n) * 10_000n;
  return { limit, fromSurplus, fromCash, factorPct: Number(factor) };
}

// ── Polite reminder templates ──

export type Tone = "FRIENDLY" | "MONTH_END" | "URGENT";
export type Lang = "en" | "bn";

const TEMPLATES: Record<Lang, Record<Tone, string>> = {
  en: {
    FRIENDLY: "Hi {name}! Hope you're doing well. Just a gentle reminder about the {amount} I lent you — whenever it's convenient, by {date} would be great. Thanks!",
    MONTH_END: "Hi {name}, it's month-end and I'm settling my accounts. Could you return the {amount} by {date}? bKash or Nagad is fine. Thank you!",
    URGENT: "Hi {name}, I really need the {amount} back now — it was due on {date}. Please send it today if you can. Thanks for understanding.",
  },
  bn: {
    FRIENDLY: "আসসালামু আলাইকুম {name}! আশা করি ভালো আছেন। আপনাকে দেওয়া {amount}-এর কথা একটু মনে করিয়ে দিচ্ছি — সুবিধামতো {date}-এর মধ্যে দিলে খুব ভালো হয়। ধন্যবাদ!",
    MONTH_END: "{name}, মাস শেষে হিসাব মিলাচ্ছি। {amount} কি {date}-এর মধ্যে ফেরত দিতে পারবেন? বিকাশ বা নগদে পাঠালেও চলবে। ধন্যবাদ!",
    URGENT: "{name}, {amount} এখন খুব দরকার — {date}-এ ফেরত দেওয়ার কথা ছিল। সম্ভব হলে আজই পাঠিয়ে দিন। বোঝার জন্য ধন্যবাদ।",
  },
};

export function reminderText(lang: Lang, tone: Tone, v: { name: string; amount: string; date: string }): string {
  return TEMPLATES[lang][tone].replace("{name}", v.name).replace("{amount}", v.amount).replace("{date}", v.date);
}

/** Pre-filled share links: the user edits and sends the message from their own WhatsApp or SMS app. */
export function shareLinks(phone: string | null, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `88${digits}` : digits; // 01711… → 8801711…
  const body = encodeURIComponent(text);
  return { whatsapp: `https://wa.me/${intl}?text=${body}`, sms: `sms:${digits}?body=${body}` };
}
