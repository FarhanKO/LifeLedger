// Validation for quick entry (zod): the drafts the AI proposes, and the actions the user confirms.
import { z } from "zod";
import { money, monthString, ymdString } from "@/server/core/validation";

const wallet = z.enum(["CASH", "BKASH", "NAGAD", "BANK"]).optional();
const taka = z.number().positive().max(1_00_00_00_000); // ≤ ৳100 crore
const text = z.string().trim().min(1).max(60);
const goalKind = z.enum(["MARRIAGE", "EDUCATION", "TRAVEL", "HOME", "HAJJ", "GADGET", "OTHER"]);

/** What the AI may propose: exactly the drafts the offline rules make (rules.ts), nothing more. */
export const draftSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["EXPENSE", "INCOME"]), amount: taka, what: text, category: z.string().optional(), wallet, date: ymdString.optional() }),
  z.object({ kind: z.literal("TRANSFER"), amount: taka, from: z.enum(["CASH", "BKASH", "NAGAD", "BANK"]), to: z.enum(["CASH", "BKASH", "NAGAD", "BANK"]), date: ymdString.optional() }),
  z.object({ kind: z.literal("GOAL_NEW"), name: text, amount: taka, by: ymdString, goalKind }),
  z.object({ kind: z.literal("GOAL_ADD"), amount: taka, goal: text, wallet }),
  z.object({ kind: z.literal("FUND_ADD"), amount: taka, wallet }),
  z.object({ kind: z.enum(["LEND", "BORROW"]), amount: taka, person: text, due: ymdString.optional(), wallet }),
  z.object({ kind: z.enum(["REPAID_TO_ME", "I_REPAID"]), amount: taka, person: text, wallet }),
  z.object({ kind: z.literal("BILL_PAY"), bill: text, amount: taka.optional(), wallet }),
  z.object({ kind: z.literal("BILL_NEW"), name: text, amount: taka, dueDay: z.number().int().min(1).max(31), category: z.string().optional(), wallet }),
  z.object({ kind: z.literal("BUDGET_SET"), category: text, amount: taka }),
  z.object({ kind: z.literal("EVENT_NEW"), name: text, amount: taka, on: ymdString }),
]);
export const draftsSchema = z.object({ actions: z.array(draftSchema).max(5) });

const id = z.string().min(1);

/** What the user confirmed in the chat. Sent back by the browser, so every field is checked again here. */
export const actionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("RECORD"), type: z.enum(["INCOME", "EXPENSE"]), amount: money(), walletId: id, categoryId: id.optional(), description: z.string().trim().min(1).max(120), date: ymdString.optional() }),
  z.object({ kind: z.literal("TRANSFER"), amount: money(), fromWalletId: id, toWalletId: id, date: ymdString.optional() }),
  z.object({ kind: z.literal("GOAL_NEW"), name: text, goalKind, target: money(), targetDate: ymdString }),
  z.object({ kind: z.literal("GOAL_ADD"), goalId: id, amount: money(), walletId: id }),
  z.object({ kind: z.literal("FUND_ADD"), amount: money(), walletId: id }),
  z.object({ kind: z.literal("LOAN"), direction: z.enum(["LENT", "BORROWED"]), contactId: id.optional(), newContact: text.optional(), amount: money(), dueOn: ymdString, walletId: id }),
  z.object({ kind: z.literal("REPAY"), loanId: id, amount: money(), walletId: id }),
  z.object({ kind: z.literal("BILL_PAY"), billId: id, walletId: id.optional(), amount: money().optional() }),
  z.object({ kind: z.literal("BILL_NEW"), name: text, amount: money(), dueDay: z.number().int().min(1).max(31), walletId: id, categoryId: id }),
  z.object({ kind: z.literal("BUDGET_SET"), month: monthString, lineId: id, planned: money() }),
  z.object({ kind: z.literal("EVENT_NEW"), name: text, eventOn: ymdString, target: money() }),
]);
export const commandSchema = z.object({ text: z.string().trim().min(1).max(500) });
export const runSchema = z.object({ action: actionSchema });

export type Action = z.infer<typeof actionSchema>;
