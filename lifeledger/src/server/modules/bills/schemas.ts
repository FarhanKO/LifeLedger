// Request validation for the bills, big-event and calendar APIs (zod).
import { z } from "zod";
import { money, monthString, ymdString } from "@/server/core/validation";

const billFields = {
  name: z.string().trim().min(1).max(60),
  shortName: z.string().trim().max(14).optional(), // label in the calendar cell
  amount: money(),
  frequency: z.enum(["MONTHLY", "QUARTERLY", "YEARLY"]),
  dueDay: z.number().int().min(1).max(31),
  walletId: z.string().min(1),
  categoryId: z.string().min(1),
  startOn: ymdString.optional(), // first due date; default = next due day from today
  note: z.string().trim().max(80).optional(),
};

export const createBillSchema = z.object({ ...billFields, frequency: billFields.frequency.default("MONTHLY") });

export const updateBillSchema = z
  .object({ ...billFields, active: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const payBillSchema = z.object({
  dueOn: ymdString.optional(), // which occurrence; default = the oldest unpaid one
  walletId: z.string().optional(), // default = the bill's wallet
  amount: money().optional(), // default = the bill amount
  paidOn: ymdString.optional(), // default = today
});

export const calendarQuerySchema = z.object({ month: monthString.optional() });
export const upcomingQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });
export const balanceQuerySchema = z.object({ before: ymdString.optional() });

const eventFields = {
  name: z.string().trim().min(1).max(60),
  shortName: z.string().trim().max(14).optional(), // label in the calendar cell
  details: z.string().trim().max(80).optional(),
  eventOn: ymdString,
  target: money(),
  saved: money({ allowZero: true }),
  reminderDays: z.array(z.number().int().min(1).max(365)).max(5),
};

export const createEventSchema = z.object({
  ...eventFields,
  saved: eventFields.saved.default(0n),
  reminderDays: eventFields.reminderDays.default([90, 30, 7]),
});

export const updateEventSchema = z
  .object(eventFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change");

export const setAsideSchema = z.object({
  amount: money(),
  walletId: z.string().optional(), // if given, the money also leaves that wallet (recorded in the tracker)
});

export type CreateBillInput = z.infer<typeof createBillSchema>;
export type UpdateBillInput = z.infer<typeof updateBillSchema>;
export type PayBillInput = z.infer<typeof payBillSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
