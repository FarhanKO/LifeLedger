// POST /api/auth/register — create an account (user or counsellor) and log in.
// A counsellor also sends their application; it stays PENDING until an admin checks the credentials.
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ApiError, handle, json, readJson } from "@/server/core/http";
import { SESSION_COOKIE, signToken } from "@/server/core/token";
import { prisma } from "@/server/infra/db";
import * as counsellors from "@/server/modules/counsellors/service";
import { applicationSchema } from "@/server/modules/counsellors/schemas";

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.email(),
    phone: z.string().trim().regex(/^01[3-9]\d{8}$/, "Use an 11-digit Bangladeshi mobile number, e.g. 017XXXXXXXX").optional(),
    password: z.string().min(8, "Use at least 8 characters").max(72),
    role: z.enum(["USER", "COUNSELLOR"]).default("USER"), // admins are created by the seed, never by sign-up
    application: applicationSchema.optional(),
  })
  .refine((v) => v.role === "USER" || v.application, { message: "Counsellors must fill in the application", path: ["application"] });

export const POST = handle(async (req) => {
  const input = registerSchema.parse(await readJson(req));
  const email = input.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw new ApiError(409, "An account with this email already exists");
  const user = await prisma.user.create({
    data: { name: input.name, email, phone: input.phone, role: input.role, passwordHash: await bcrypt.hash(input.password, 10) },
  });
  if (input.role === "COUNSELLOR" && input.application) await counsellors.apply(user, input.application);
  const token = await signToken({ id: user.id, role: user.role, name: user.name });
  // A new user starts with the life-stage assessment; a counsellor sees their (pending) desk.
  const home = user.role === "COUNSELLOR" ? "/counsellor" : "/onboarding";
  const res = json({ token, home, user: { id: user.id, name: user.name, email: user.email, role: user.role } }, 201);
  res.headers.set("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  return res;
});
