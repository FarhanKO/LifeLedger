// Request validation for the household, remittance and cash-out APIs (zod). Amounts come in as taka.
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";

export const createHouseholdSchema = z.object({ name: z.string().trim().min(1).max(60) });

export const inviteSchema = z.object({
  email: z.email(),
  name: z.string().trim().min(1).max(60),
  role: z.enum(["CONTRIBUTOR", "VIEWER"]).default("CONTRIBUTOR"),
});

export const respondSchema = z.object({ accept: z.boolean() });
export const roleSchema = z.object({ role: z.enum(["OWNER", "CONTRIBUTOR", "VIEWER"]) });

export const visibilitySchema = z.object({ visible: z.array(z.enum(["income", "budget", "goals", "emergencyFund", "debts"])) });

export const expenseSchema = z.object({
  title: z.string().trim().min(1).max(80),
  categoryName: z.string().trim().min(1),
  amount: money(),
  spentOn: ymdString.optional(),
  walletId: z.string().min(1), // the payer's wallet the money left
  splitRule: z.enum(["EQUAL", "PERCENT", "INCOME"]),
  percents: z.record(z.string(), z.number().min(0).max(100)).optional(), // memberId → % for a custom split
});

export const settleSchema = z.object({ toMemberId: z.string().min(1), amount: money(), walletId: z.string().min(1) });

export const budgetLineSchema = z.object({ categoryName: z.string().trim().min(1), monthlyLimit: money() });

export const sharedGoalSchema = z.object({ name: z.string().trim().min(1).max(60), target: money(), targetDate: ymdString });
export const sharedContributionSchema = z.object({ amount: money(), walletId: z.string().min(1) });

export const remittanceSchema = z.object({
  currency: z.enum(["USD", "EUR", "GBP", "SAR", "AED", "MYR"]),
  amount: z.number().positive().max(1_000_000), // foreign amount, e.g. 205.50
  channel: z.enum(["BANK", "EXCHANGE_HOUSE", "APP"]),
  channelName: z.string().trim().min(1).max(40),
  creditedBdt: money(),
  fees: money({ allowZero: true }).default(0n),
  incentiveCredited: z.boolean().default(true),
  receivedOn: ymdString.optional(),
  walletId: z.string().min(1),
  linkTransactionId: z.string().optional(), // the income is already in the tracker
});

export const cashOutQuerySchema = z.object({ amount: z.coerce.number().positive().max(10_000_000) });

export const mfsFeeSchema = z.object({
  provider: z.string().trim().min(1).max(30),
  method: z.enum(["AGENT", "ATM", "BANK_TRANSFER"]),
  upTo: money().nullable().optional(),
  ratePct: z.number().min(0).max(10),
  fixed: money({ allowZero: true }).default(0n),
  note: z.string().trim().max(80).optional(),
});
