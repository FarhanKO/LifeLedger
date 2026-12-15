// Request validation for the emergency-fund and resilience APIs (zod).
import { z } from "zod";
import { money, monthString } from "@/server/core/validation";

// The only hand-typed number: money that was already in the fund before tracking started.
export const profileSchema = z.object({ openingBalance: money({ allowZero: true }) });

// The user's own target (null = use the suggested one) and how many months to reach it in.
export const planSchema = z.object({ customTarget: money().nullable(), planMonths: z.number().int().min(1).max(60) });

export const contributionSchema = z.object({ amount: money(), walletId: z.string().min(1) });

export const autoTransferSchema = z.object({ amount: money(), walletId: z.string().min(1), dayOfMonth: z.number().int().min(1).max(31) });

export const snapshotSchema = z.object({ month: monthString.optional() });
