// Request validation for the Tax Rebate & Investment Planner API (zod). Amounts come in as taka.
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";

export const taxProfileSchema = z.object({
  grossSalary: money({ allowZero: true }),
  festivalBonus: money({ allowZero: true }),
  businessIncome: money({ allowZero: true }), // business earnings for the year
  freelanceIncome: money({ allowZero: true }).default(0n), // freelance earnings (may be tax-free, see freelanceClaim)
  otherIncome: money({ allowZero: true }), // interest, profit, rent received, other taxable income
  taxPaid: money({ allowZero: true }).default(0n), // already deducted at source or paid in advance this year
  freelanceClaim: z.boolean().default(false), // "my freelance income qualifies for this year's exemption"
  category: z.enum(["GENERAL", "WOMAN_SENIOR", "DISABLED", "FREEDOM_FIGHTER"]),
  location: z.enum(["DHAKA_CTG", "OTHER_CITY", "ELSEWHERE"]),
});

export const riskQuizSchema = z.object({ answers: z.array(z.number().int().min(1).max(3)).length(5) });

export const investmentSchema = z.object({
  optionKey: z.string().min(1),
  amount: money(),
  madeOn: ymdString.optional(),
  providerId: z.string().optional(),
  goalId: z.string().optional(), // count it towards a savings goal too
  walletId: z.string().optional(), // needed with goalId: the money leaves this wallet
  note: z.string().trim().max(80).optional(),
});

export const growQuerySchema = z.object({
  monthly: z.coerce.number().positive().max(10_000_000).default(5000),
  years: z.coerce.number().int().min(1).max(30).default(3),
});

// ── Admin ──

const slab = z.object({ width: z.number().positive().nullable(), ratePct: z.number().min(0).max(100) });

export const taxYearPatchSchema = z
  .object({
    taxFree: z.record(z.string(), z.number().min(0)),
    slabs: z.array(slab).min(1),
    minimumTax: z.record(z.string(), z.number().min(0)),
    salaryExemptCap: money(),
    rebateIncomePct: z.number().int().min(0).max(100),
    rebateInvestPct: z.number().int().min(0).max(100),
    rebateCap: money(),
    inflationPct: z.number().int().min(0).max(50),
    freelanceExempt: z.boolean(),
    active: z.literal(true),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const optionPatchSchema = z
  .object({ name: z.string().trim().min(1), annualCap: money().nullable(), returnMinPct: z.number().min(0).max(50), returnMaxPct: z.number().min(0).max(50), lockIn: z.string().trim().min(1) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const providerSchema = z.object({
  optionKey: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  channel: z.string().trim().min(1).max(80),
  rateText: z.string().trim().min(1).max(60),
  minAmount: money(),
  lockIn: z.string().trim().min(1).max(60),
  documents: z.array(z.string().trim().min(1)).max(8),
  link: z.url().optional(),
});

export const providerPatchSchema = providerSchema.omit({ optionKey: true }).partial().refine((v) => Object.keys(v).length > 0, "Send at least one field to change");
