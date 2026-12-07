// Request validation for the shock simulator and recovery planner APIs (zod).
// Months are counted from next month (1 = December when today is in November).
import { z } from "zod";

const month = z.number().int().min(1).max(12);
const amount = z.number().min(0).max(100_000_000);

export const shockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("JOB_LOSS"), startMonth: month, months: z.number().int().min(1).max(12), severance: amount.default(0) }),
  z.object({ type: z.literal("INCOME_CUT"), startMonth: month, months: z.number().int().min(1).max(12), percent: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal("MEDICAL"), month, bill: amount, insurancePct: z.number().int().min(0).max(100).default(0) }),
  z.object({ type: z.literal("REPAIR"), month, cost: amount }),
  z.object({ type: z.literal("DEPENDENT"), startMonth: month, monthlyCost: amount }),
]);

export const simulateSchema = z.object({ shocks: z.array(shockSchema).min(1, "Add at least one shock").max(6) });

export const saveScenarioSchema = simulateSchema.extend({
  name: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(80),
});

export const updateScenarioSchema = saveScenarioSchema.partial().refine((v) => Object.keys(v).length > 0, "Send at least one field");

// Up to three saved scenarios can be compared side by side.
export const compareQuerySchema = z.object({
  ids: z.string().min(1).transform((s) => s.split(",").filter(Boolean)).pipe(z.array(z.string()).min(1).max(3, "Compare at most three scenarios")),
});

// Recovery Mode starts from a saved scenario or from a real event ("I lost my job").
export const REAL_EVENTS = ["JOB_LOSS", "INCOME_CUT", "MEDICAL", "REPAIR", "DEPENDENT"] as const;
export const activateRecoverySchema = z
  .object({ scenarioId: z.string().min(1).optional(), event: z.enum(REAL_EVENTS).optional() })
  .refine((v) => Boolean(v.scenarioId) !== Boolean(v.event), "Send either scenarioId or event");

export const taskSchema = z.object({ done: z.boolean() });
