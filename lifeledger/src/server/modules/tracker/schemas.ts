// Request validation for the tracker API (zod). Amounts come in as taka and leave as paisa.
import { z } from "zod";
import { money, monthString, ymdString as ymd } from "@/server/core/validation";

export const bucketEnum = z.enum(["ESSENTIALS", "DISCRETIONARY", "DEBT", "SAVINGS", "GOALS"]);
export const methodEnum = z.enum(["CASH", "BKASH", "NAGAD", "CARD", "BANK"]);
export const typeEnum = z.enum(["INCOME", "EXPENSE"]);

export const createWalletSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(["CASH", "BANK", "MOBILE"]),
  label: z.string().trim().max(40).optional(),
  mask: z.string().regex(/^\d{3,4}$/, "Last 3–4 digits only").optional(),
  openingBalance: money({ allowZero: true }).default(0n),
});

export const updateWalletSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    label: z.string().trim().max(40),
    mask: z.string().regex(/^\d{3,4}$/, "Last 3–4 digits only"),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send name, label or mask");

export const createRecurringSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: money(),
  walletId: z.string().min(1),
  categoryId: z.string().min(1),
  description: z.string().trim().min(1).max(120),
  dayOfMonth: z.number().int().min(1).max(31),
});

export const updateRecurringSchema = z.object({ active: z.boolean() });

export const createTransactionSchema = z.object({
  type: typeEnum,
  amount: money(),
  walletId: z.string().min(1),
  description: z.string().trim().min(1).max(120),
  date: ymd.optional(), // default: today
  categoryId: z.string().optional(), // leave out → auto-categorise
  bucket: bucketEnum.optional(), // leave out → the category's default bucket
  method: methodEnum.optional(), // leave out → from the wallet
  note: z.string().trim().max(300).optional(),
  repeatMonthly: z.boolean().optional(), // also post it automatically every month
});

export const updateTransactionSchema = createTransactionSchema
  .omit({ repeatMonthly: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const listTransactionsSchema = z.object({
  q: z.string().trim().optional(),
  from: ymd.optional(),
  to: ymd.optional(),
  type: typeEnum.optional(),
  categoryId: z.string().optional(),
  bucket: bucketEnum.optional(),
  walletId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0), // skip this many, for "Load more"
});

export const importCsvSchema = z.object({
  walletId: z.string().min(1),
  fileName: z.string().trim().max(100).default("statement.csv"),
  csv: z.string().min(1, "Paste the CSV text"),
  mapping: z.object({
    date: z.string().min(1),
    description: z.string().min(1),
    amount: z.string().min(1),
    type: z.string().optional(), // e.g. "Dr/Cr" or bKash's "Send Money" / "Cash Out"
    ref: z.string().optional(), // bank reference number or bKash/Nagad TrxID
  }),
  dryRun: z.boolean().default(false), // true = preview only, nothing saved
  // Lines flagged as already recorded or as a transfer that the user still wants imported as new entries.
  importAnyway: z.array(z.number().int().positive()).max(1000).default([]),
});

export const duplicatesQuerySchema = z.object({
  from: ymd.optional(), // scan window; default: the last 60 days
  to: ymd.optional(),
  transactionId: z.string().optional(), // only pairs that include this entry (checked right after saving it)
});

export const resolveDuplicateSchema = z
  .object({
    aId: z.string().min(1),
    bId: z.string().min(1),
    action: z.enum(["keep", "delete", "merge"]), // keep both · delete one · merge into one
    deleteId: z.string().optional(), // which one to delete
  })
  .refine((v) => v.aId !== v.bId, { message: "Pick two different entries", path: ["bId"] })
  .refine((v) => v.action !== "delete" || v.deleteId === v.aId || v.deleteId === v.bId, { message: "Delete one of the two entries", path: ["deleteId"] });

export const monthQuerySchema = z.object({
  month: monthString.optional(),
});

export const suggestQuerySchema = z.object({ description: z.string().trim().min(1) });

export const updateRuleSchema = z.object({ status: z.literal("KEPT") });

export const runRecurringSchema = z.object({ asOf: ymd.optional() });

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsSchema>;
export type ImportCsvInput = z.infer<typeof importCsvSchema>;
export type ResolveDuplicateInput = z.infer<typeof resolveDuplicateSchema>;
