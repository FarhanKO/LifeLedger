// Quick entry from the chat (Layer 3): turns drafts into proposals the user can check, and runs the ones they confirm.
// Drafts come from the offline rules (rules.ts) or, for text the rules can't read, from the AI (ai/commands.ts).
// Nothing is saved until the user taps the button on a proposal; then the same module services as the normal
// pages do the work (tracker, goals, emergency fund, IOUs, bills, budget), with all their own checks.
import type { z } from "zod";
import { ApiError } from "@/server/core/http";
import { formatBDT, formatTaka } from "@/server/core/money";
import { addDays, fmtDay, parseYmd, today, ymd } from "@/server/core/time";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as goals from "@/server/modules/goals/service";
import * as tracker from "@/server/modules/tracker/service";
import { bestMatch, categoryOf, type Draft, type WalletHint } from "./rules";
import type { Action, actionSchema } from "./schemas";

/** An action as it travels to the browser and back (amounts in taka, not paisa). */
type ActionInput = z.input<typeof actionSchema>;

export type Proposal = {
  title: string; // "Expense · Rickshaw"
  icon: string;
  lines: string[]; // what will happen, in plain words
  button: string; // "Add", "Save goal", "Pay bill"…
  action: ActionInput;
  pickWallet?: "walletId" | "fromWalletId"; // the user may change this wallet before confirming
  pickCategory?: "INCOME" | "EXPENSE"; // the user may change the category before confirming
  warning?: string;
};
export type Problem = { title: string; text: string };
export type Source = "rules" | "ai";

/** Everything of the user's that a draft may point at, loaded once per message. */
async function context(userId: string) {
  const [wallets, categories, goalList, billList, ledger, lines] = await Promise.all([
    tracker.listWallets(userId), tracker.listCategories(), goals.progress(userId), bills.listBills(userId), debt.ledger(userId), budget.currentLines(userId),
  ]);
  return { wallets: wallets.wallets, categories, goals: goalList, bills: billList, contacts: ledger.contacts, loans: ledger.loans, budget: lines };
}
type Context = Awaited<ReturnType<typeof context>>;

/** The wallet the user named ("bkash", "bank"…), else Cash, else their first wallet. */
function walletFor(ctx: Context, hint?: WalletHint) {
  const byHint: Record<WalletHint, (w: Context["wallets"][number]) => boolean> = {
    CASH: (w) => w.type === "CASH",
    BKASH: (w) => /bkash/i.test(w.name),
    NAGAD: (w) => /nagad/i.test(w.name),
    BANK: (w) => w.type === "BANK",
  };
  return (hint && ctx.wallets.find(byHint[hint])) ?? ctx.wallets.find(byHint.CASH) ?? ctx.wallets[0];
}

const taka = (n: number) => formatTaka(n);
const day = (date?: string) => (date ? fmtDay(parseYmd(date)) : "Today");

/** One draft → a proposal to confirm, or a problem to tell the user about (e.g. no goal with that name). */
function toProposal(d: Draft, ctx: Context): Proposal | Problem {
  const wallet = "wallet" in d ? walletFor(ctx, d.wallet) : walletFor(ctx);
  if (!wallet) return { title: "No wallet yet", text: "Add a wallet (Cash, bKash, bank…) on the Transactions page first." };
  const categoryId = (name?: string, kind: "INCOME" | "EXPENSE" = "EXPENSE") => ctx.categories.find((c) => c.name === name && c.kind === kind)?.id;

  switch (d.kind) {
    case "EXPENSE":
    case "INCOME": {
      const expense = d.kind === "EXPENSE";
      return {
        title: `${expense ? "Expense" : "Income"} · ${d.what}`, icon: expense ? "arrow-up-right" : "arrow-down-left", button: "Add",
        lines: [`${taka(d.amount)} · ${d.category ?? "category from your past entries"}`, `${expense ? "From" : "Into"} ${wallet.name} · ${day(d.date)}`],
        action: { kind: "RECORD", type: d.kind, amount: d.amount, walletId: wallet.id, categoryId: categoryId(d.category, d.kind), description: d.what, date: d.date },
        pickWallet: "walletId", pickCategory: d.kind,
      };
    }
    case "TRANSFER": {
      const from = walletFor(ctx, d.from), to = walletFor(ctx, d.to);
      if (!from || !to || from.id === to.id) return { title: "Transfer", text: "I need two different wallets of yours, e.g. “bKash theke 500 cash e”." };
      return {
        title: `Transfer · ${from.name} → ${to.name}`, icon: "arrow-left-right", button: "Move money",
        lines: [`${taka(d.amount)} from ${from.name} to ${to.name}`, `${day(d.date)} · not counted as spending`],
        action: { kind: "TRANSFER", amount: d.amount, fromWalletId: from.id, toWalletId: to.id, date: d.date },
      };
    }
    case "GOAL_NEW":
      return {
        title: `New goal · ${d.name}`, icon: "target", button: "Save goal",
        lines: [`${taka(d.amount)} by ${day(d.by)}`, "Medium priority · change it on the Goals page"],
        action: { kind: "GOAL_NEW", name: d.name, goalKind: d.goalKind, target: d.amount, targetDate: d.by },
      };
    case "GOAL_ADD": {
      const goal = bestMatch(d.goal, ctx.goals) ?? (ctx.goals.length === 1 ? ctx.goals[0] : undefined);
      if (!goal) return { title: "Which goal?", text: ctx.goals.length ? `Your goals: ${ctx.goals.map((g) => g.name).join(", ")}.` : "You have no goals yet. Try “new goal laptop 80000 by Dec 2027”." };
      return {
        title: `Add to goal · ${goal.name}`, icon: "target", button: "Add to goal",
        lines: [`${taka(d.amount)} from ${wallet.name}`, "Recorded as a Goals expense"],
        action: { kind: "GOAL_ADD", goalId: goal.id, amount: d.amount, walletId: wallet.id }, pickWallet: "walletId",
      };
    }
    case "FUND_ADD":
      return {
        title: "Emergency fund top-up", icon: "shield", button: "Add to fund",
        lines: [`${taka(d.amount)} from ${wallet.name}`, "Moves your Resilience Score"],
        action: { kind: "FUND_ADD", amount: d.amount, walletId: wallet.id }, pickWallet: "walletId",
      };
    case "LEND":
    case "BORROW": {
      if (!d.person) return { title: d.kind === "LEND" ? "Lent to whom?" : "Borrowed from whom?", text: "Add the person's name, e.g. “lent 2000 to Arif”." };
      const contact = bestMatch(d.person, ctx.contacts);
      const due = d.due ?? ymd(addDays(today(), 30));
      const lent = d.kind === "LEND";
      return {
        title: `${lent ? "Lent to" : "Borrowed from"} ${contact?.name ?? d.person}`, icon: "hand-coins", button: "Save IOU",
        lines: [`${taka(d.amount)} ${lent ? "from" : "into"} ${wallet.name}`, `Due back ${day(due)}${contact ? "" : ` · ${d.person} is added to your contacts`}`],
        action: { kind: "LOAN", direction: lent ? "LENT" : "BORROWED", ...(contact ? { contactId: contact.id } : { newContact: d.person }), amount: d.amount, dueOn: due, walletId: wallet.id },
        pickWallet: "walletId",
      };
    }
    case "REPAID_TO_ME":
    case "I_REPAID": {
      const direction = d.kind === "REPAID_TO_ME" ? "LENT" : "BORROWED";
      const contact = bestMatch(d.person, ctx.contacts);
      const loan = contact && ctx.loans.find((l) => l.contact.id === contact.id && l.direction === direction && !l.settledOn);
      if (!loan) return { title: "No open IOU", text: `I can't find money ${direction === "LENT" ? `${d.person || "they"} owe${d.person ? "s" : ""} you` : `you owe ${d.person || "them"}`}. Check Debts & IOUs.` };
      const warning = d.amount > loan.outstanding ? `Only ${loan.outstandingText} is still open.` : undefined;
      return {
        title: direction === "LENT" ? `${loan.contact.name} paid you back` : `You paid back ${loan.contact.name}`, icon: "coins", button: "Record repayment",
        lines: [`${taka(d.amount)} ${direction === "LENT" ? "into" : "from"} ${wallet.name}`, `${loan.outstandingText} was still open`],
        action: { kind: "REPAY", loanId: loan.id, amount: d.amount, walletId: wallet.id }, pickWallet: "walletId", warning,
      };
    }
    case "BILL_PAY": {
      const bill = bestMatch(d.bill, ctx.bills.map((b) => ({ ...b, name: `${b.name} ${b.shortName}` })));
      if (bill) {
        return {
          title: `Pay bill · ${bill.shortName}`, icon: "receipt", button: "Pay bill",
          lines: [`${d.amount ? taka(d.amount) : bill.amountText} · the next unpaid one`, d.wallet ? `From ${wallet.name}` : "From the bill's own wallet"],
          action: { kind: "BILL_PAY", billId: bill.id, ...(d.wallet ? { walletId: wallet.id } : {}), ...(d.amount ? { amount: d.amount } : {}) },
        };
      }
      // Not one of their saved bills: with an amount it is simply an expense.
      if (d.amount) return toProposal({ kind: "EXPENSE", amount: d.amount, what: `${d.bill || "Bill"} bill`, category: categoryOf(d.bill, "EXPENSE") ?? "Utilities", wallet: d.wallet }, ctx);
      return { title: "Which bill?", text: ctx.bills.length ? `Your bills: ${ctx.bills.map((b) => b.shortName).join(", ")}.` : "You have no saved bills yet." };
    }
    case "BILL_NEW": {
      const category = d.category ?? "Other";
      return {
        title: `New bill · ${d.name}`, icon: "calendar", button: "Save bill",
        lines: [`${taka(d.amount)} every month on day ${d.dueDay}`, `${category} · paid from ${wallet.name}`],
        action: { kind: "BILL_NEW", name: d.name, amount: d.amount, dueDay: d.dueDay, walletId: wallet.id, categoryId: categoryId(category) ?? categoryId("Other")! },
        pickWallet: "walletId",
      };
    }
    case "BUDGET_SET": {
      if (!ctx.budget) return { title: "No budget yet", text: "Make this month's budget on the Budget page first." };
      const line = ctx.budget.lines.find((l) => l.categoryName === d.category) ?? bestMatch(d.category, ctx.budget.lines);
      if (!line) return { title: "Budget", text: `Your budget has no ${d.category} line.` };
      return {
        title: `Budget · ${line.name}`, icon: "chart-pie", button: "Set budget",
        lines: [`${taka(d.amount)} planned for ${ctx.budget.month}`, line.locked ? "This line is locked on the Budget page" : "The rest of the plan stays as it is"],
        action: { kind: "BUDGET_SET", month: ctx.budget.month, lineId: line.id, planned: d.amount },
      };
    }
    case "EVENT_NEW":
      return {
        title: `Countdown · ${d.name}`, icon: "calendar-heart", button: "Start countdown",
        lines: [`${taka(d.amount)} needed by ${day(d.on)}`, "Reminders 90, 30 and 7 days before"],
        action: { kind: "EVENT_NEW", name: d.name, eventOn: d.on, target: d.amount },
      };
  }
}

/** Names the AI may see to match "laptop goal" or "DESCO": goal and bill names only, no people, no numbers. */
export async function names(userId: string) {
  const [goalList, billList] = await Promise.all([goals.progress(userId), bills.listBills(userId)]);
  return { goals: goalList.map((g) => g.name), bills: billList.map((b) => b.shortName) };
}

/** Proposals for the user to check, plus the wallet and category lists for the pickers on each card. */
export async function propose(userId: string, drafts: Draft[], source: Source, note?: string) {
  const ctx = await context(userId);
  // A note from the caller (e.g. "the AI read the amount from words") is added to every card's warning.
  const results = drafts.map((d) => toProposal(d, ctx)).map((r) => ("action" in r && note ? { ...r, warning: [r.warning, note].filter(Boolean).join(" ") } : r));
  return {
    source,
    proposals: results.filter((r): r is Proposal => "action" in r),
    problems: results.filter((r): r is Problem => !("action" in r)),
    wallets: ctx.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, balanceText: w.balanceText })),
    categories: ctx.categories.filter((c) => !["Transfer", "Money lent", "IOU repayment", "Money borrowed", "IOU repaid to me"].includes(c.name)).map((c) => ({ id: c.id, name: c.name, kind: c.kind, icon: c.icon })),
  };
}

/** Run one confirmed action through the module that owns it. Returns what happened and where to see it. */
export async function run(userId: string, a: Action): Promise<{ text: string; href: string }> {
  switch (a.kind) {
    case "RECORD": {
      const r = await tracker.recordTransaction(userId, { type: a.type, amount: a.amount, walletId: a.walletId, categoryId: a.categoryId, description: a.description, date: a.date }, { learn: false });
      return { text: `${formatBDT(a.amount)} ${a.type === "EXPENSE" ? "spent on" : "received for"} ${r.transaction.category.name} · ${r.wallet.name} now ${r.wallet.balanceText}`, href: "/transactions" };
    }
    case "TRANSFER":
      await tracker.transfer(userId, { fromWalletId: a.fromWalletId, toWalletId: a.toWalletId, amount: a.amount, note: "Moved from the chat", date: a.date });
      return { text: "Money moved between your wallets", href: "/transactions" };
    case "GOAL_NEW": {
      const g = await goals.create(userId, { name: a.name, kind: a.goalKind, target: a.target, targetDate: a.targetDate, priority: 2 });
      return { text: `Goal “${g.name}” saved`, href: "/goals" };
    }
    case "GOAL_ADD":
      await goals.contribute(userId, a.goalId, { amount: a.amount, walletId: a.walletId });
      return { text: "Added to your goal", href: "/goals" };
    case "FUND_ADD": {
      const r = await emergency.contribute(userId, a.amount, a.walletId);
      return { text: `Emergency fund now ${r.fund.savedText ?? "updated"}`, href: "/emergency-fund" };
    }
    case "LOAN": {
      const contactId = a.contactId ?? (a.newContact ? (await debt.createContact(userId, { name: a.newContact, relation: "FRIEND" })).id : undefined);
      if (!contactId) throw new ApiError(400, "Say who the money is with");
      const r = await debt.createLoan(userId, { contactId, direction: a.direction, amount: a.amount, dueOn: a.dueOn, walletId: a.walletId, ratePct: 0, installments: 1 });
      return { text: `IOU saved${r.warning ? ` · ${r.warning}` : ""}`, href: "/debts" };
    }
    case "REPAY":
      await debt.repay(userId, a.loanId, { amount: a.amount, walletId: a.walletId });
      return { text: "Repayment recorded", href: "/debts" };
    case "BILL_PAY":
      await bills.payBill(userId, a.billId, { walletId: a.walletId, amount: a.amount });
      return { text: "Bill paid and recorded", href: "/bills" };
    case "BILL_NEW":
      await bills.createBill(userId, { name: a.name, amount: a.amount, dueDay: a.dueDay, walletId: a.walletId, categoryId: a.categoryId, frequency: "MONTHLY" });
      return { text: `Bill “${a.name}” added to your calendar`, href: "/bills" };
    case "BUDGET_SET":
      if ((await budget.setPlannedAmounts(userId, a.month, [{ lineId: a.lineId, planned: a.planned }])) === 0) throw new ApiError(404, "That budget line is gone");
      return { text: "Budget updated", href: "/budget" };
    case "EVENT_NEW":
      await bills.createEvent(userId, { name: a.name, eventOn: a.eventOn, target: a.target, saved: 0n, reminderDays: [90, 30, 7] });
      return { text: `Countdown to ${a.name} started`, href: "/bills" };
  }
}
