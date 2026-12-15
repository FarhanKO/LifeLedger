// Request validation for the Settings screen (zod).
import { z } from "zod";
import { newPassword } from "@/server/core/validation";
import { LANGUAGES, START_PAGES, TEXT_SIZES } from "./rules";

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 letters").max(60),
  // Empty text clears the number; otherwise the same 11-digit rule as sign-up.
  phone: z
    .string()
    .trim()
    .regex(/^(01[3-9]\d{8})?$/, "Use an 11-digit Bangladeshi mobile number, e.g. 017XXXXXXXX")
    .transform((v) => v || null),
});

export const passwordSchema = z.object({
  current: z.string().max(72).optional(),
  next: newPassword,
});

export const displaySchema = z.object({
  language: z.enum(LANGUAGES),
  textSize: z.enum(TEXT_SIZES),
  reduceMotion: z.boolean(),
  startPage: z.enum(START_PAGES.map((p) => p.href) as [string, ...string[]]),
});

export const deleteAccountSchema = z.object({
  confirm: z.string().max(20),
  password: z.string().max(72).optional(),
});

export const exportQuerySchema = z.object({ format: z.enum(["json", "csv"]).default("json") });

export type ProfileInput = z.infer<typeof profileSchema>;
export type PasswordInput = z.infer<typeof passwordSchema>;
export type DisplayInput = z.infer<typeof displaySchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
