// Request validation for the assessment API (zod). Each section is optional so one step can be saved at a time.
import { z } from "zod";

const amount = z.number().min(0).max(100_000_000);
const count = z.number().int().min(0).max(20);

export const sections = {
  income: z.object({
    type: z.enum(["SALARY", "FREELANCE", "BUSINESS", "STUDENT"]),
    sources: z.array(z.enum(["Salary", "Freelance", "Business", "Remittance", "Family support", "Tuition / part-time"])).max(6).default([]),
    lowestMonth: amount,
    typicalMonth: amount,
  }),
  household: z.object({
    marital: z.enum(["Single", "Married", "Divorced / widowed"]),
    parents: count, children: count, siblings: count,
    monthlySupport: amount, sharesHousehold: z.boolean(),
    // Sets the tax-free limit in the tax planner; optional because older answers don't have it.
    taxpayer: z.enum(["GENERAL", "WOMAN_SENIOR", "DISABLED", "FREEDOM_FIGHTER"]).optional(),
  }),
  housing: z.object({ type: z.enum(["RENT", "OWN", "FAMILY"]), rent: amount, city: z.string().trim().min(1).max(40) }),
  obligations: z.object({ essentials: amount, utilities: amount, other: amount }),
  savings: z.object({ emergencyFund: amount, wallets: amount, dps: amount, gold: amount, land: amount.default(0), other: amount }),
  debts: z.array(z.object({ name: z.string().trim().min(1).max(40), balance: amount, ratePct: z.number().min(0).max(100), emi: z.number().positive() })).max(10),
  goals: z.array(z.object({ name: z.string().trim().min(1).max(40), amount: amount, by: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM") })).max(10),
};

export const answersSchema = z.object(sections);

export const saveStepSchema = z.object({
  step: z.number().int().min(1).max(7),
  answers: z.object(sections).partial().refine((v) => Object.keys(v).length > 0, "Send at least one section"),
});

export const compareQuerySchema = z.object({ from: z.coerce.number().int().min(1), to: z.coerce.number().int().min(1) });
