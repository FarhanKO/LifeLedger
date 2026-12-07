// POST /api/auth/login — email + password → signed token (also set as the browser session cookie).
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ApiError, handle, json, readJson } from "@/server/core/http";
import { homeFor } from "@/server/core/home";
import { SESSION_COOKIE, signToken } from "@/server/core/token";
import { prisma } from "@/server/infra/db";

const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

export const POST = handle(async (req) => {
  const { email, password } = loginSchema.parse(await readJson(req));
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new ApiError(401, "Wrong email or password");
  const token = await signToken({ id: user.id, role: user.role, name: user.name });
  const res = json({ token, home: homeFor(user.role), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  res.headers.set("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  return res;
});
