// Member 1 · Farhan — Debt Manager & Dhar-Dena (IOU) Ledger + Lending Trust Score.
// Formal debts pay their installments through the Payment Calendar (bills module); every payment and every
// IOU movement is a tracker transaction, so wallets, cash flow and the dashboard always agree.
import type { Debt, DebtPayment, IouContact, IouLoan, IouPayment } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, percent, roundTo, sumPaisa, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addMonths, daysBetween, fmtDay, fmtMonth, now, parseYmd, today, ymd } from "@/server/core/time";
import { emit } from "@/server/infra/events";
import { prisma } from "@/server/infra/db";
import * as bills from "@/server/modules/bills/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import {
  amortize, debtToIncome, extraPaymentEffect, reminderText, safeToLend as safeToLendRule, shareLinks, simulate, splitPayment,
  trustScore, type Lang, type PeerLoan, type Strategy, type StrategyDebt, type Tone,
} from "./rules";
import type { CreateDebtInput, CreateLoanInput } from "./schemas";

const LOAN_CATEGORY = "Loan EMI";
/** Tracker categories for peer money (seeded). Borrowed cash and repayments to me are not income; money lent is a receivable. */
export const IOU_CATEGORY = { LENT: "Money lent", BORROWED: "Money borrowed", REPAID_TO_ME: "IOU repaid to me", I_REPAID: "IOU repayment" };

type DebtRow = Debt & { payments: DebtPayment[] };

const balanceOf = (d: DebtRow): Paisa => d.openingBalance - sumPaisa(d.payments.map((p) => p.principal));
const toBps = (pct: number) => Math.round(pct * 100);
const whole = (p: Paisa) => roundTo(p, 100n); // projections are shown in whole taka

// ── Formal debts ──

/**
 * Installments paid from the Payment Calendar become debt payments here (reconcile on read).
 * Only payments made after the debt was added count: the opening balance already includes earlier ones.
 */
async function reconcile(userId: string) {
  const debts = await prisma.debt.findMany({ where: { userId, billId: { not: null }, closedAt: null }, include: { payments: { orderBy: { paidOn: "asc" } } } });
  for (const debt of debts) {
    const known = new Set(debt.payments.map((p) => p.transactionId));
    const fresh = (await bills.paymentsOf(userId, debt.billId!)).filter((p) => !known.has(p.transactionId) && p.paidAt >= debt.createdAt);
    let balance = balanceOf(debt);
    for (const p of fresh) {
      const split = splitPayment(balance, debt.rateBps, p.amount, false);
      await prisma.debtPayment.create({ data: { debtId: debt.id, paidOn: p.dueOn, amount: p.amount, interest: split.interest, principal: split.principal, transactionId: p.transactionId } });
      balance -= split.principal;
    }
    if (fresh.length) await closeIfPaid(userId, debt.id);
  }
}

/** A debt whose balance reached zero is closed and its installment is paused in the calendar. */
async function closeIfPaid(userId: string, id: string) {
  const d = await prisma.debt.findUniqueOrThrow({ where: { id }, include: { payments: true } });
  if (balanceOf(d) > 0n || d.closedAt) return false;
  await prisma.debt.update({ where: { id }, data: { closedAt: now() } });
  if (d.billId) await bills.setBillsActive(userId, [d.billId], false);
  return true;
}

async function findDebts(userId: string, includeClosed = false) {
  await reconcile(userId);
  return prisma.debt.findMany({
    where: { userId, closedAt: includeClosed ? undefined : null },
    include: { payments: { orderBy: { paidOn: "asc" } } },
    orderBy: [{ customOrder: "asc" }, { createdAt: "asc" }],
  });
}

async function findDebt(userId: string, id: string) {
  await reconcile(userId);
  const d = await prisma.debt.findFirst({ where: { id, userId }, include: { payments: { orderBy: { paidOn: "asc" } } } });
  if (!d) throw notFound("Debt");
  return d;
}

function toDebtDto(d: DebtRow, nextDue: { dueOn: string; label: string; status: string } | null) {
  const balance = balanceOf(d);
  const plan = amortize(balance, d.rateBps, d.installment);
  const paidPrincipal = d.principal - balance;
  return {
    id: d.id, name: d.name, kind: d.kind, lender: d.lender,
    ratePct: d.rateBps / 100, rateText: `${d.rateBps / 100}%`,
    principal: toTaka(d.principal), principalText: formatBDT(d.principal),
    balance: toTaka(balance), balanceText: formatBDT(balance),
    installment: toTaka(d.installment), installmentText: formatBDT(d.installment),
    paidPercent: Math.min(100, Math.max(0, percent(paidPrincipal, d.principal))),
    tenureMonths: d.tenureMonths,
    customOrder: d.customOrder,
    billId: d.billId,
    nextDue,
    closed: d.closedAt !== null,
    payoff: plan.paysOff
      ? { months: plan.months, label: fmtMonth(addMonths(today(), plan.months, 1)), interestText: formatBDT(whole(plan.totalInterest)) }
      : { months: null, label: "Never at this installment", interestText: "—" },
    payments: d.payments.slice(-6).reverse().map((p) => ({
      id: p.id, paidOn: ymd(p.paidOn), label: fmtDay(p.paidOn), amountText: formatBDT(p.amount),
      interestText: formatBDT(p.interest), principalText: formatBDT(p.principal), extra: p.extra,
    })),
  };
}

/** Formal installments a month (open debts only) — DTI, the resilience score and alerts read this. Peer IOUs never count. */
export async function monthlyInstallments(userId: string): Promise<{ total: Paisa; count: number }> {
  const debts = await findDebts(userId);
  return { total: sumPaisa(debts.map((d) => d.installment)), count: debts.length };
}

/** Balance of debts above 15% a year (the goal waterfall pays these before the full emergency fund). */
export async function highInterestBalance(userId: string): Promise<Paisa> {
  const debts = await findDebts(userId);
  return sumPaisa(debts.filter((d) => d.rateBps > 1500).map(balanceOf));
}

function dtiBand(dti: number) {
  return dti <= 20 ? { label: "Healthy", tone: "green" } : dti <= 40 ? { label: "Watch", tone: "amber" } : { label: "High", tone: "red" };
}

export async function list(userId: string) {
  const [debts, billList, plan] = await Promise.all([findDebts(userId, true), bills.listBills(userId), onboarding.planningInputs(userId)]);
  const nextById = new Map(billList.map((b) => [b.id, b.nextDue]));
  const open = debts.filter((d) => !d.closedAt);
  const owed = sumPaisa(open.map(balanceOf));
  const installments = sumPaisa(open.map((d) => d.installment));
  const income = plan?.safeBaseline ?? 0n;
  const dti = debtToIncome(installments, income);
  return {
    debts: debts.map((d) => toDebtDto(d, d.billId ? (nextById.get(d.billId) ?? null) : null)),
    totals: {
      owed: toTaka(owed), owedText: formatBDT(owed),
      installments: toTaka(installments), installmentsText: formatBDT(installments),
      dti, dtiBand: dtiBand(dti), incomeText: formatBDT(income),
      note: "Debt-to-income uses formal loan installments only — money owed to friends and family (Dhar-Dena) is kept apart.",
    },
  };
}

export async function get(userId: string, id: string) {
  const d = await findDebt(userId, id);
  const next = d.billId ? ((await bills.listBills(userId)).find((b) => b.id === d.billId)?.nextDue ?? null) : null;
  return toDebtDto(d, next);
}

/** Add a debt. Its installment becomes a monthly bill in the Payment Calendar (or links an existing one). */
export async function create(userId: string, input: CreateDebtInput) {
  if (input.balance > input.principal) throw new ApiError(400, "The outstanding balance can't be more than the amount borrowed");
  let billId = input.linkBillId;
  if (billId) {
    if (!(await bills.listBills(userId)).some((b) => b.id === billId)) throw notFound("Bill");
    if (await prisma.debt.findUnique({ where: { billId } })) throw new ApiError(409, "That bill already belongs to another debt");
  } else {
    const category = await tracker.categoryByName(LOAN_CATEGORY);
    const created = await bills.createBill(userId, {
      name: `${input.name} installment`, shortName: input.name.slice(0, 14), amount: input.installment, frequency: "MONTHLY",
      dueDay: input.dueDay, walletId: input.walletId, categoryId: category.id, note: "Loan installment", startOn: input.startOn,
    });
    billId = created.bill.id;
  }
  const count = await prisma.debt.count({ where: { userId } });
  const debt = await prisma.debt.create({
    data: {
      userId, name: input.name, kind: input.kind, lender: input.lender, principal: input.principal, openingBalance: input.balance,
      rateBps: toBps(input.ratePct), installment: input.installment, tenureMonths: input.tenureMonths,
      startOn: input.startOn ? parseYmd(input.startOn) : today(), billId, customOrder: count,
      createdAt: now(), // the opening balance is "as of now", so later calendar payments reduce it
    },
  });
  return get(userId, debt.id);
}

export async function update(userId: string, id: string, patch: { name?: string; lender?: string; ratePct?: number; installment?: Paisa }) {
  const d = await findDebt(userId, id);
  await prisma.debt.update({
    where: { id },
    data: { name: patch.name, lender: patch.lender, rateBps: patch.ratePct === undefined ? undefined : toBps(patch.ratePct), installment: patch.installment },
  });
  // A new installment amount also changes the bill in the Payment Calendar (and its Google Calendar event).
  if (patch.installment && d.billId) await bills.updateBill(userId, d.billId, { amount: patch.installment });
  return get(userId, id);
}

/** Remove a debt. Its payments stay in the tracker; the calendar installment is paused, not deleted. */
export async function remove(userId: string, id: string) {
  const d = await findDebt(userId, id);
  await prisma.debt.delete({ where: { id } });
  if (d.billId) await bills.setBillsActive(userId, [d.billId], false);
  return { deleted: id, name: d.name, billPaused: Boolean(d.billId) };
}

/** Pay this month's installment (through the calendar) or an extra amount that goes straight to principal. */
export async function pay(userId: string, id: string, input: { extra: boolean; amount?: Paisa; walletId?: string; paidOn?: string }) {
  const d = await findDebt(userId, id);
  if (d.closedAt) throw new ApiError(409, `${d.name} is already paid off`);
  const balance = balanceOf(d);
  if (!input.extra) {
    if (!d.billId) throw new ApiError(400, "This debt has no installment in the Payment Calendar");
    await bills.payBill(userId, d.billId, { walletId: input.walletId, amount: input.amount, paidOn: input.paidOn });
  } else {
    if (!input.amount) throw new ApiError(400, "Enter the extra amount");
    if (input.amount > balance) throw new ApiError(400, `Only ${formatBDT(balance)} is left on ${d.name}`);
    const walletId = input.walletId ?? (await defaultWallet(userId, d.billId));
    const category = await tracker.categoryByName(LOAN_CATEGORY);
    const amount = input.amount;
    await tracker.recordTransaction(
      userId,
      { type: "EXPENSE", amount, walletId, description: `${d.name} — extra payment`, categoryId: category.id, bucket: "DEBT", date: input.paidOn },
      {
        learn: false,
        afterCreate: async (db, tx) => {
          await db.debtPayment.create({ data: { debtId: d.id, paidOn: input.paidOn ? parseYmd(input.paidOn) : today(), amount, interest: 0n, principal: amount, extra: true, transactionId: tx.id } });
        },
      },
    );
  }
  await reconcile(userId);
  const closed = await closeIfPaid(userId, id);
  return { debt: await get(userId, id), paidOff: closed };
}

async function defaultWallet(userId: string, billId: string | null) {
  if (billId) {
    const bill = (await bills.listBills(userId)).find((b) => b.id === billId);
    if (bill) return bill.wallet.id;
  }
  const wallets = await tracker.listWallets(userId);
  if (!wallets.wallets.length) throw new ApiError(400, "Add a wallet first");
  return wallets.wallets[0].id;
}

/** Month-by-month amortization from today's balance. */
export async function schedule(userId: string, id: string) {
  const d = await findDebt(userId, id);
  const plan = amortize(balanceOf(d), d.rateBps, d.installment);
  const next = d.billId ? (await bills.listBills(userId)).find((b) => b.id === d.billId)?.nextDue : null;
  const first = next ? parseYmd(next.dueOn) : today();
  return {
    debt: { id: d.id, name: d.name, balanceText: formatBDT(balanceOf(d)), rateText: `${d.rateBps / 100}%`, installmentText: formatBDT(d.installment) },
    paysOff: plan.paysOff,
    months: plan.months,
    totalInterestText: formatBDT(whole(plan.totalInterest)),
    rows: plan.rows.map((r, i) => ({
      month: r.month, dueLabel: fmtDay(addMonths(first, i)), year: addMonths(first, i).getUTCFullYear(),
      paymentText: formatBDT(r.payment), interestText: formatBDT(r.interest), principalText: formatBDT(r.principal), balanceText: formatBDT(r.balance), balance: toTaka(r.balance),
    })),
  };
}

const STRATEGY_TEXT: Record<Strategy, { name: string; detail: string }> = {
  AVALANCHE: { name: "Avalanche", detail: "Highest interest first — pays the least interest." },
  SNOWBALL: { name: "Snowball", detail: "Smallest balance first — quick wins keep you going." },
  CUSTOM: { name: "Custom", detail: "Your own order." },
};

/** Compare Avalanche, Snowball and Custom with an optional extra monthly amount. */
export async function strategies(userId: string, extraTaka: number) {
  const debts = await findDebts(userId);
  const list: StrategyDebt[] = debts.map((d) => ({ id: d.id, name: d.name, balance: balanceOf(d), rateBps: d.rateBps, installment: d.installment, customOrder: d.customOrder }));
  const extra = toPaisa(extraTaka.toFixed(2));
  if (!list.length) return { extra: extraTaka, extraText: formatBDT(extra), strategies: [], recommended: null, effect: null };
  const results = (["AVALANCHE", "SNOWBALL", "CUSTOM"] as Strategy[]).map((s) => {
    const r = simulate(list, s, extra);
    return {
      key: s, ...STRATEGY_TEXT[s], months: r.months, paysOff: r.paysOff,
      debtFreeLabel: r.paysOff ? fmtMonth(addMonths(today(), r.months, 1)) : "Not within 50 years",
      interest: toTaka(r.totalInterest), interestText: formatBDT(whole(r.totalInterest)),
      order: r.order.map((o) => ({ ...o, paidOffLabel: o.paidOffMonth ? fmtMonth(addMonths(today(), o.paidOffMonth, 1)).replace(/^(\w{3})\w*/, "$1") : null })),
      path: r.path.map(toTaka),
    };
  });
  const best = [...results].sort((a, b) => a.interest - b.interest || a.months - b.months)[0];
  const effect = extraPaymentEffect(list, best.key, extra);
  return {
    extra: extraTaka,
    extraText: formatBDT(extra),
    strategies: results,
    recommended: best.key,
    effect: {
      monthsSooner: effect.monthsSooner,
      interestSaved: toTaka(effect.interestSaved),
      text: extra > 0n
        ? `Adding ${formatBDT(extra)} a month makes you debt-free ${effect.monthsSooner} month${effect.monthsSooner === 1 ? "" : "s"} sooner and saves ${formatBDT(whole(effect.interestSaved))} in interest.`
        : "Add an extra monthly amount to see how much sooner you could be debt-free.",
    },
  };
}

/** Save the user's own order for the Custom strategy. */
export async function setOrder(userId: string, ids: string[]) {
  const mine = new Set((await prisma.debt.findMany({ where: { userId }, select: { id: true } })).map((d) => d.id));
  if (ids.some((id) => !mine.has(id))) throw notFound("Debt");
  await prisma.$transaction(ids.map((id, i) => prisma.debt.update({ where: { id }, data: { customOrder: i } })));
  return { order: ids };
}

// ── Dhar-Dena (IOU) ledger ──

type LoanRow = IouLoan & { payments: IouPayment[]; contact: IouContact };

const repaidOf = (l: { payments: IouPayment[] }) => sumPaisa(l.payments.map((p) => p.amount));

function loanStatus(l: IouLoan, outstanding: Paisa, t: Date) {
  if (l.settledOn || outstanding <= 0n) return { key: "SETTLED", label: "Settled", tone: "green" };
  const days = daysBetween(t, l.dueOn);
  if (days < 0) return { key: "OVERDUE", label: `${-days} day${days === -1 ? "" : "s"} overdue`, tone: "red" };
  if (days <= 7) return { key: "DUE_SOON", label: days === 0 ? "Due today" : `Due in ${days} day${days === 1 ? "" : "s"}`, tone: "amber" };
  return { key: "OPEN", label: `Due ${fmtDay(l.dueOn)}`, tone: "neutral" };
}

function toLoanDto(l: LoanRow) {
  const repaid = repaidOf(l);
  const outstanding = l.amount - repaid;
  return {
    id: l.id, direction: l.direction,
    contact: { id: l.contact.id, name: l.contact.name, relation: l.contact.relation, phone: l.contact.phone },
    amount: toTaka(l.amount), amountText: formatBDT(l.amount),
    repaid: toTaka(repaid), repaidText: formatBDT(repaid),
    outstanding: toTaka(outstanding > 0n ? outstanding : 0n), outstandingText: formatBDT(outstanding > 0n ? outstanding : 0n),
    startedOn: ymd(l.startedOn), startedLabel: fmtDay(l.startedOn),
    dueOn: ymd(l.dueOn), dueLabel: fmtDay(l.dueOn),
    ratePct: l.rateBps / 100, installments: l.installments, note: l.note,
    settledOn: l.settledOn ? ymd(l.settledOn) : null,
    status: loanStatus(l, outstanding, today()),
    payments: l.payments.map((p) => ({ id: p.id, label: fmtDay(p.paidOn), amountText: formatBDT(p.amount) })),
  };
}

/** Lending Trust Score for one contact, from every loan the user gave them. */
function trustFor(loans: LoanRow[]) {
  const peer: PeerLoan[] = loans.filter((l) => l.direction === "LENT").map((l) => ({ amount: l.amount, repaid: repaidOf(l), startedOn: l.startedOn, dueOn: l.dueOn, settledOn: l.settledOn }));
  const t = trustScore(peer, today());
  const tone = t.level === "Reliable" ? "green" : t.level === "Fair" || t.level === "No history" ? "amber" : "red";
  return { score: t.score, level: t.level, tone, factors: t.factors };
}

async function findLoans(userId: string) {
  return prisma.iouLoan.findMany({ where: { userId }, include: { payments: { orderBy: { paidOn: "asc" } }, contact: true }, orderBy: [{ settledOn: { sort: "asc", nulls: "first" } }, { dueOn: "asc" }] });
}

/** The whole ledger: who owes me, whom I owe, totals and each contact's trust score. */
export async function ledger(userId: string) {
  const [loans, contacts] = await Promise.all([findLoans(userId), prisma.iouContact.findMany({ where: { userId }, orderBy: { name: "asc" } })]);
  const open = loans.filter((l) => !l.settledOn);
  const left = (l: LoanRow) => l.amount - repaidOf(l);
  const owedToMe = sumPaisa(open.filter((l) => l.direction === "LENT").map(left));
  const iOwe = sumPaisa(open.filter((l) => l.direction === "BORROWED").map(left));
  const overdue = open.filter((l) => l.dueOn < today()).length;
  return {
    totals: {
      owedToMe: toTaka(owedToMe), owedToMeText: formatBDT(owedToMe),
      iOwe: toTaka(iOwe), iOweText: formatBDT(iOwe),
      net: toTaka(owedToMe - iOwe), netText: formatBDT(owedToMe - iOwe, { sign: true }),
      overdue,
    },
    loans: loans.map(toLoanDto),
    contacts: contacts.map((c) => {
      const theirs = loans.filter((l) => l.contactId === c.id);
      const lentOpen = sumPaisa(theirs.filter((l) => l.direction === "LENT" && !l.settledOn).map(left));
      const borrowedOpen = sumPaisa(theirs.filter((l) => l.direction === "BORROWED" && !l.settledOn).map(left));
      return {
        id: c.id, name: c.name, phone: c.phone, relation: c.relation,
        owesMeText: formatBDT(lentOpen), iOweText: formatBDT(borrowedOpen), loans: theirs.length,
        trust: trustFor(theirs),
      };
    }),
  };
}

export async function createContact(userId: string, input: { name: string; phone?: string; relation: string }) {
  if (await prisma.iouContact.findUnique({ where: { userId_name: { userId, name: input.name } } })) throw new ApiError(409, `${input.name} is already in your contacts`);
  const c = await prisma.iouContact.create({ data: { userId, ...input } });
  return { id: c.id, name: c.name, phone: c.phone, relation: c.relation };
}

export async function updateContact(userId: string, id: string, patch: { name?: string; phone?: string; relation?: string }) {
  if (!(await prisma.iouContact.findFirst({ where: { id, userId } }))) throw notFound("Contact");
  const c = await prisma.iouContact.update({ where: { id }, data: patch });
  return { id: c.id, name: c.name, phone: c.phone, relation: c.relation };
}

/** Deleting a contact deletes their loans; the money movements stay in the tracker history. */
export async function deleteContact(userId: string, id: string) {
  const c = await prisma.iouContact.findFirst({ where: { id, userId } });
  if (!c) throw notFound("Contact");
  await prisma.iouContact.delete({ where: { id } });
  return { deleted: id, name: c.name };
}

/** Average monthly surplus of the last 3 full months: income − essentials − discretionary − debt payments. */
async function averageSurplus(userId: string): Promise<Paisa> {
  const start = addMonths(today(), -3, 1);
  const end = addMonths(today(), 0, 1);
  const [income, spent] = await Promise.all([
    tracker.totalBetween(userId, "INCOME", start, end, { exclude: [IOU_CATEGORY.BORROWED, IOU_CATEGORY.REPAID_TO_ME] }),
    tracker.bucketTotal(userId, ["ESSENTIALS", "DISCRETIONARY", "DEBT"], start, end),
  ]);
  return (income - spent) / 3n;
}

/**
 * "Can I afford to lend?": half a normal month's surplus, never more than the wallets can spare after the bills due
 * before the next income and a week of essentials, scaled by the borrower's trust score.
 */
export async function safeToLend(userId: string, contactId?: string) {
  const [avgSurplus, wallets, upcoming, plan] = await Promise.all([averageSurplus(userId), tracker.walletTotal(userId), bills.upcoming(userId, 30), onboarding.planningInputs(userId)]);
  const billsDue = toPaisa(upcoming.dueBeforeNextIncome.total.toFixed(2));
  const buffer = (plan?.essentials ?? 0n) / 4n; // one week of essentials stays in the wallets
  let trust = { score: 50, level: "No history", tone: "amber" } as { score: number; level: string; tone: string };
  let name: string | null = null;
  if (contactId) {
    const contact = await prisma.iouContact.findFirst({ where: { id: contactId, userId } });
    if (!contact) throw notFound("Contact");
    name = contact.name;
    trust = trustFor((await findLoans(userId)).filter((l) => l.contactId === contactId));
  }
  const r = safeToLendRule({ avgSurplus, wallets: wallets.total, billsDue, essentials: buffer, score: trust.score });
  const monthly = ((r.fromSurplus * BigInt(r.factorPct)) / 100n / 10_000n) * 10_000n; // what a normal month can spare
  return {
    contact: name, trust,
    limit: toTaka(r.limit), limitText: formatBDT(r.limit),
    afterIncome: toTaka(monthly), afterIncomeText: formatBDT(monthly),
    factorPct: r.factorPct,
    explanation: r.limit > 0n
      ? `Up to ${formatBDT(r.limit)} is safe today: half your usual surplus (${formatBDT(avgSurplus)}), within what your wallets can spare, × ${r.factorPct}% for a ${trust.level.toLowerCase()} borrower. Your emergency fund is never counted.`
      : `Lending now would eat into the ${formatBDT(billsDue)} of bills due before ${upcoming.dueBeforeNextIncome.beforeLabel} and your essentials. After your next income you could lend up to ${formatBDT(monthly)}.`,
    numbers: { avgSurplusText: formatBDT(avgSurplus), walletsText: formatBDT(wallets.total), billsDueText: formatBDT(billsDue), bufferText: formatBDT(buffer) },
  };
}

/** Record money lent or borrowed. With a wallet, the cash movement is recorded in the tracker too. */
export async function createLoan(userId: string, input: CreateLoanInput) {
  const contact = await prisma.iouContact.findFirst({ where: { id: input.contactId, userId } });
  if (!contact) throw notFound("Contact");
  const startedOn = input.startedOn ? parseYmd(input.startedOn) : today();
  const dueOn = parseYmd(input.dueOn);
  if (dueOn < startedOn) throw new ApiError(400, "The return date must be after the loan date");
  const check = input.direction === "LENT" ? await safeToLend(userId, contact.id) : null;

  const loan = await prisma.iouLoan.create({
    data: {
      userId, contactId: contact.id, direction: input.direction, amount: input.amount, startedOn, dueOn,
      rateBps: toBps(input.ratePct), installments: input.installments, note: input.note,
    },
  });
  if (input.walletId) {
    const lent = input.direction === "LENT";
    const category = await tracker.categoryByName(lent ? IOU_CATEGORY.LENT : IOU_CATEGORY.BORROWED);
    const recorded = await tracker.recordTransaction(
      userId,
      { type: lent ? "EXPENSE" : "INCOME", amount: input.amount, walletId: input.walletId, categoryId: category.id, date: ymd(startedOn), description: lent ? `Lent to ${contact.name}` : `Borrowed from ${contact.name}`, note: input.note },
      { learn: false },
    );
    await prisma.iouLoan.update({ where: { id: loan.id }, data: { transactionId: recorded.transaction.id } });
  }
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  const warning = check && input.amount > toPaisa(check.limit.toFixed(2)) ? `This is more than the ${check.limitText} that is safe to lend right now.` : null;
  return { loan: toLoanDto((await prisma.iouLoan.findUniqueOrThrow({ where: { id: loan.id }, include: { payments: true, contact: true } }))), warning, safeToLend: check };
}

/** A repayment (full or partial). The loan is settled when everything is back. */
export async function repay(userId: string, loanId: string, input: { amount: Paisa; walletId?: string; paidOn?: string }) {
  const loan = await prisma.iouLoan.findFirst({ where: { id: loanId, userId }, include: { payments: true, contact: true } });
  if (!loan) throw notFound("Loan");
  if (loan.settledOn) throw new ApiError(409, "This loan is already settled");
  const left = loan.amount - repaidOf(loan);
  if (input.amount > left) throw new ApiError(400, `Only ${formatBDT(left)} is left on this loan`);
  const paidOn = input.paidOn ? parseYmd(input.paidOn) : today();

  let transactionId: string | null = null;
  if (input.walletId) {
    const theyPay = loan.direction === "LENT";
    const category = await tracker.categoryByName(theyPay ? IOU_CATEGORY.REPAID_TO_ME : IOU_CATEGORY.I_REPAID);
    const recorded = await tracker.recordTransaction(
      userId,
      { type: theyPay ? "INCOME" : "EXPENSE", amount: input.amount, walletId: input.walletId, categoryId: category.id, date: ymd(paidOn), description: theyPay ? `${loan.contact.name} repaid` : `Repaid ${loan.contact.name}`, bucket: theyPay ? undefined : "DEBT" },
      { learn: false },
    );
    transactionId = recorded.transaction.id;
  }
  await prisma.iouPayment.create({ data: { loanId, amount: input.amount, paidOn, transactionId } });
  const settled = input.amount === left;
  if (settled) await prisma.iouLoan.update({ where: { id: loanId }, data: { settledOn: paidOn } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  const fresh = await prisma.iouLoan.findUniqueOrThrow({ where: { id: loanId }, include: { payments: { orderBy: { paidOn: "asc" } }, contact: true } });
  return { loan: toLoanDto(fresh), settled };
}

/** Delete a loan entry (its tracker transactions are kept as history). */
export async function deleteLoan(userId: string, loanId: string) {
  const loan = await prisma.iouLoan.findFirst({ where: { id: loanId, userId }, include: { contact: true } });
  if (!loan) throw notFound("Loan");
  await prisma.iouLoan.delete({ where: { id: loanId } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { deleted: loanId, contact: loan.contact.name };
}

/** A polite reminder in Bangla or English, ready to send from the user's own WhatsApp or SMS. */
export async function reminder(userId: string, loanId: string, lang: Lang, tone: Tone) {
  const loan = await prisma.iouLoan.findFirst({ where: { id: loanId, userId }, include: { payments: true, contact: true } });
  if (!loan) throw notFound("Loan");
  if (loan.direction !== "LENT") throw new ApiError(400, "Reminders are for money other people owe you");
  const left = loan.amount - repaidOf(loan);
  const text = reminderText(lang, tone, { name: loan.contact.name, amount: formatBDT(left), date: fmtDay(loan.dueOn) });
  return { text, lang, tone, ...shareLinks(loan.contact.phone, text), hasPhone: Boolean(loan.contact.phone) };
}

/** Small summary for the dashboard and the insights engine. */
export async function summary(userId: string) {
  const [debtList, iou] = await Promise.all([list(userId), ledger(userId)]);
  const open = debtList.debts.filter((d) => !d.closed);
  return {
    owedText: debtList.totals.owedText, installmentsText: debtList.totals.installmentsText, dti: debtList.totals.dti, dtiBand: debtList.totals.dtiBand,
    debts: open.map((d) => ({ id: d.id, name: d.name, balanceText: d.balanceText, rateText: d.rateText, paidPercent: d.paidPercent, nextDue: d.nextDue })),
    iou: iou.totals,
    overdueLoans: iou.loans.filter((l) => l.status.key === "OVERDUE" && l.direction === "LENT").map((l) => ({ id: l.id, name: l.contact.name, outstandingText: l.outstandingText, label: l.status.label })),
  };
}

/** Open debts with raw numbers (for the insights engine's "pay extra" suggestion and the AI snapshot). */
export async function openDebts(userId: string) {
  return (await findDebts(userId)).map((d) => ({ id: d.id, name: d.name, balance: balanceOf(d), rateBps: d.rateBps, installment: d.installment }));
}

