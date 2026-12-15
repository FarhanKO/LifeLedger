// Request validation for log-in, sign-up and the Google sign-in pages (zod).
import { z } from "zod";
import { newPassword } from "@/server/core/validation";
import { applicationSchema } from "@/server/modules/counsellors/service";

export const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.email(),
    phone: z.string().trim().regex(/^01[3-9]\d{8}$/, "Use an 11-digit Bangladeshi mobile number, e.g. 017XXXXXXXX").optional(),
    password: newPassword,
    role: z.enum(["USER", "COUNSELLOR"]).default("USER"), // admins are created by the seed, never by sign-up
    application: applicationSchema.optional(),
  })
  .refine((v) => v.role === "USER" || v.application, { message: "Counsellors must fill in the application", path: ["application"] });

/** What the mock Google page posts (SSO_MODE mock only). */
export const mockGoogleSchema = z.object({
  state: z.string().min(1),
  email: z.email(),
  name: z.string().trim().max(60).default(""),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
