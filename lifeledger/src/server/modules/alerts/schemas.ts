// Request validation for the Financial Risk Alerts API (zod).
import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");

export const preferencesSchema = z
  .object({
    dtiPct: z.number().int().min(10).max(90),
    largeTxMultiple: z.number().int().min(2).max(10),
    shortageDays: z.number().int().min(1).max(30),
    fundMonths: z.number().int().min(1).max(6),
    email: z.boolean(),
    push: z.boolean(),
    quietStart: time.nullable(),
    quietEnd: time.nullable(),
    weeklyDigest: z.boolean(),
    mutedKinds: z.array(z.enum(["BUDGET_OVERRUN", "CASH_SHORTAGE", "DEBT_BURDEN", "LOW_FUND", "LARGE_TX", "GOAL_BEHIND"])),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one setting to change");

export const alertPatchSchema = z.object({ read: z.literal(true) });

export const pushSubscriptionSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export const simulateSchema = z.object({ type: z.enum(["delivered", "opened", "bounced"]) });
