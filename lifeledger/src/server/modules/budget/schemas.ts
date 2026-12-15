// Request validation for the budget and festival APIs (zod).
import { z } from "zod";
import { money, monthString, ymdString } from "@/server/core/validation";

const templateName = z.string().trim().min(1).max(40);

export const generateBudgetSchema = z.object({ month: monthString, template: templateName.optional() });

export const regenerateSchema = z.object({ template: templateName });

// Comfort-first rule: the user chooses how hard the rebalancer may cut a line (10–20% a month).
export const updateBudgetSchema = z.object({ maxCutPct: z.number().int().min(10).max(20) });

export const updateLineSchema = z
  .object({ planned: money({ allowZero: true }), locked: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send planned or locked");

// apply=false → preview only. What the cuts can't cover is caught up over 1–3 months.
export const rebalanceSchema = z.object({ apply: z.boolean().default(false), catchUpMonths: z.number().int().min(1).max(3).default(3) });

export const tradeOffQuerySchema = z.object({ lineId: z.string().min(1), cut: z.coerce.number().positive() });

export const applyTradeOffSchema = z.object({ lineId: z.string().min(1), cut: money() });

export const catchUpSaveSchema = z.object({ walletId: z.string().min(1), amount: money().optional() });

const shares = z
  .array(z.object({ label: z.string().trim().min(1).max(24), percent: z.number().int().min(1).max(100), color: z.enum(["ink", "blue", "violet", "amber", "green"]) }))
  .min(1)
  .max(6)
  .refine((s) => s.reduce((a, x) => a + x.percent, 0) === 100, "Shares must add up to 100%");

export const createFestivalSchema = z
  .object({ name: z.string().trim().min(1).max(40), date: ymdString, template: templateName.optional(), shares: shares.optional() })
  .refine((v) => v.template || v.shares, { message: "Pick a size (Small, Moderate or Big) or send your own shares", path: ["template"] });

export const updateFestivalSchema = z
  .object({ name: z.string().trim().min(1).max(40), date: ymdString, shares })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send name, date or shares");

export const bonusSchema = z.object({ amount: money(), walletId: z.string().min(1), note: z.string().trim().max(80).optional() });

export const topUpSchema = z.object({ amount: money(), walletId: z.string().min(1) });
