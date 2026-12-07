// Request validation for the counsellor directory, booking, desk, help-directory and admin APIs (zod).
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";
import { EMERGENCY_TYPES, LANGUAGES, SPECIALIZATIONS } from "./rules";

export const searchSchema = z.object({
  q: z.string().trim().max(60).optional(),
  specialization: z.enum(SPECIALIZATIONS).optional(),
  language: z.enum(LANGUAGES).optional(),
  minFee: z.coerce.number().min(0).optional(),
  maxFee: z.coerce.number().positive().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  date: ymdString.optional(), // has an open slot on this day
});

export const profileQuerySchema = z.object({ from: ymdString.optional() });

export const bookSchema = z.object({
  slotId: z.string().min(1),
  topic: z.string().trim().min(3).max(80),
  note: z.string().trim().max(400).optional(),
});

export const earliestSchema = z.object({ type: z.enum(EMERGENCY_TYPES) });

export const helpQuerySchema = z.object({ type: z.enum(EMERGENCY_TYPES).optional() });

export const contactSchema = z.object({
  type: z.enum(EMERGENCY_TYPES),
  title: z.string().trim().min(2).max(40),
  subtitle: z.string().trim().min(2).max(60),
  action: z.string().trim().min(5).max(300),
  phone: z.string().trim().regex(/^[0-9+ -]{3,20}$/, "Digits only").optional(),
  link: z.url().optional(),
  template: z.string().trim().max(2000).optional(),
  icon: z.string().trim().min(2).max(30).default("info"),
  sortOrder: z.number().int().min(0).max(99).default(0),
});

export const updateContactSchema = contactSchema.partial().refine((v) => Object.keys(v).length > 0, "Send at least one field");

// Counsellor desk: the counsellor edits their own listing.
export const listingSchema = z
  .object({
    about: z.string().trim().max(600),
    specializations: z.array(z.enum(SPECIALIZATIONS)).min(1).max(4),
    languages: z.array(z.enum(LANGUAGES)).min(1),
    fee: money(),
    minutes: z.number().int().min(15).max(120),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field");

export const availabilitySchema = z.object({
  weekday: z.number().int().min(0).max(6), // 0 = Sunday
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)"),
});

export const leaveSchema = z.object({ day: ymdString });

// Counsellor application (multi-step sign-up form, step 2).
export const applicationSchema = z.object({
  credential: z.string().trim().min(3).max(80), // "FCA · Chartered Accountant"
  experienceYears: z.number().int().min(0).max(60),
  specializations: z.array(z.enum(SPECIALIZATIONS)).min(1).max(4),
  languages: z.array(z.enum(LANGUAGES)).min(1),
  fee: money(),
  about: z.string().trim().max(600).optional(),
});

export const reviewApplicationSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().min(5).max(300).optional(),
}).refine((v) => v.action === "APPROVE" || v.reason, { message: "Give a reason when rejecting", path: ["reason"] });
