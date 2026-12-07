// Request validation for the Savings Goal Planner API (zod). Amounts come in as taka.
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";

const kind = z.enum(["MARRIAGE", "EDUCATION", "TRAVEL", "HOME", "HAJJ", "GADGET", "OTHER"]);

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind,
  target: money(),
  targetDate: ymdString,
  priority: z.number().int().min(1).max(3).default(2), // 1 high · 2 medium · 3 low
  openingSaved: money({ allowZero: true }).default(0n), // already put aside before tracking
});

export const updateGoalSchema = z
  .object({ name: z.string().trim().min(1).max(60), kind, target: money(), targetDate: ymdString, priority: z.number().int().min(1).max(3) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const contributeSchema = z.object({ amount: money(), walletId: z.string().min(1), note: z.string().trim().max(80).optional() });
