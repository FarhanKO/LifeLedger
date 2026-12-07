// Request validation for the Life-Event Planner API (zod). Component amounts are taka at today's prices.
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";

const component = z.object({ label: z.string().trim().min(1).max(60), amount: z.number().min(0).max(1_000_000_000), included: z.boolean() });
const type = z.enum(["MARRIAGE", "MOVING_OUT", "CHILD", "EDUCATION_LOCAL", "EDUCATION_ABROAD", "HOME", "JOB_CHANGE", "BUSINESS"]);

export const planSchema = z.object({
  type,
  name: z.string().trim().min(1).max(60).optional(),
  eventDate: ymdString,
  components: z.array(component).min(1).max(15).optional(), // default = the admin's template
  monthlyCost: money({ allowZero: true }).optional(), // ongoing cost after the event
  inflationPct: z.number().min(0).max(30).optional(),
  savedSoFar: money({ allowZero: true }).optional(),
});

export const planPatchSchema = planSchema.omit({ type: true }).partial().refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const happenedSchema = z.object({ happenedOn: ymdString.optional() });

export const templatePatchSchema = z
  .object({ name: z.string().trim().min(1).max(60), components: z.array(z.object({ label: z.string().trim().min(1), amount: z.number().min(0) })).min(1), monthlyCost: money({ allowZero: true }) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");
