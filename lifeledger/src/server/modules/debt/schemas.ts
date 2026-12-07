// Request validation for the Debt Manager and Dhar-Dena (IOU) APIs (zod). Amounts come in as taka.
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";

export const debtKind = z.enum(["PERSONAL_LOAN", "CREDIT_CARD", "EDUCATION", "HOME", "BNPL", "OTHER"]);

export const createDebtSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: debtKind,
  lender: z.string().trim().min(1).max(60),
  principal: money(), // originally borrowed
  balance: money(), // outstanding today
  ratePct: z.number().min(0).max(60), // yearly interest, e.g. 14 or 24.5
  installment: money(),
  tenureMonths: z.number().int().min(1).max(360),
  dueDay: z.number().int().min(1).max(31),
  walletId: z.string().min(1), // where the installment is paid from
  startOn: ymdString.optional(), // first installment; default = the next due day
  linkBillId: z.string().optional(), // use an installment that is already in the Payment Calendar
});

export const updateDebtSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    lender: z.string().trim().min(1).max(60),
    ratePct: z.number().min(0).max(60),
    installment: money(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const payDebtSchema = z.object({
  extra: z.boolean().default(false), // false = this month's installment (through the Payment Calendar)
  amount: money().optional(), // required for an extra payment
  walletId: z.string().optional(),
  paidOn: ymdString.optional(),
});

export const strategyQuerySchema = z.object({ extra: z.coerce.number().min(0).max(10_000_000).default(0) });

export const orderSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });

// ── Dhar-Dena ──

export const relation = z.enum(["FRIEND", "RELATIVE", "COLLEAGUE", "SHOP", "OTHER"]);

export const createContactSchema = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().regex(/^\+?[0-9 -]{6,16}$/, "Enter a phone number like 01711-000000").optional(),
  relation: relation.default("FRIEND"),
});

export const updateContactSchema = createContactSchema.partial().refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const createLoanSchema = z.object({
  contactId: z.string().min(1),
  direction: z.enum(["LENT", "BORROWED"]),
  amount: money(),
  startedOn: ymdString.optional(),
  dueOn: ymdString,
  ratePct: z.number().min(0).max(60).default(0),
  installments: z.number().int().min(1).max(36).default(1),
  note: z.string().trim().max(120).optional(),
  walletId: z.string().optional(), // empty = goods on credit (baki), no money moved
});

export const repaySchema = z.object({
  amount: money(),
  walletId: z.string().optional(),
  paidOn: ymdString.optional(),
});

export const reminderQuerySchema = z.object({
  lang: z.enum(["en", "bn"]).default("en"),
  tone: z.enum(["FRIENDLY", "MONTH_END", "URGENT"]).default("FRIENDLY"),
});

export type CreateDebtInput = z.infer<typeof createDebtSchema>;
export type CreateLoanInput = z.infer<typeof createLoanSchema>;
