// Request validation for the paid-consultation APIs (zod).
import { z } from "zod";
import { money, ymdString } from "@/server/core/validation";
import { SECTIONS } from "./rules";

export const respondSchema = z
  .object({ action: z.enum(["ACCEPT", "DECLINE", "PROPOSE"]), message: z.string().trim().max(200).optional(), slotId: z.string().min(1).optional() })
  .refine((v) => v.action !== "PROPOSE" || v.slotId, { message: "Choose the slot to propose", path: ["slotId"] });

export const proposalSchema = z.object({ accept: z.boolean() });

export const paySchema = z.object({ method: z.enum(["BKASH", "NAGAD", "CARD"]) });

// SSLCommerz posts the IPN (and the browser return) as a form; tran_id, val_id and status are the fields we
// need. A failed or cancelled payment has no val_id.
export const ipnSchema = z.object({ tran_id: z.string().min(1), val_id: z.string().min(1).optional(), status: z.string().min(1) });

export const cancelSchema = z.object({ reason: z.string().trim().max(200).optional() });

export const createTaskSchema = z.object({ title: z.string().trim().min(3).max(120), dueOn: ymdString });

export const updateTaskSchema = z
  .object({ progress: z.number().int().min(0).max(100), progressLabel: z.string().trim().max(60), done: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send progress, progressLabel or done");

export const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), review: z.string().trim().max(500).optional() });

export const shareSchema = z
  .object({
    cashflow: z.boolean(), budget: z.boolean(), debts: z.boolean(), emergencyFund: z.boolean(), simulations: z.boolean(),
    extendDays: z.number().int().min(1).max(30), revoke: z.literal(true),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one change");

// Before the session the user chooses what the counsellor may see, and for how many days.
export const createShareSchema = z.object({ sections: z.array(z.enum(SECTIONS)).min(1, "Pick at least one section").max(5), days: z.number().int().min(1).max(30) });

export const notesSchema = z.object({ privateNotes: z.string().max(4000) });

// A paid follow-up in one of the counsellor's own open slots (fee and length default to their listing).
export const followUpSchema = z.object({
  slotId: z.string().min(1), minutes: z.number().int().min(15).max(120).optional(), fee: money().optional(), note: z.string().trim().max(200).optional(),
});

// Admin: platform commission taken from each consultation fee.
export const commissionSchema = z.object({ commissionPct: z.number().int().min(0).max(50) });

// The counsellor starts the call. meetLink is only needed when Google Calendar isn't connected:
// they open meet.google.com/new and paste the room here.
export const startCallSchema = z.object({ meetLink: z.string().trim().max(200).optional() });
