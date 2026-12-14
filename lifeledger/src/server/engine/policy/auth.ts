// Who is calling? Every API route starts with requireUser(req), which reads the
// Bearer token (Postman) or the session cookie (browser) and checks the role (RBAC).
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError } from "@/server/core/http";
import { SESSION_COOKIE, verifyToken, type TokenUser } from "@/server/core/token";
import { prisma } from "@/server/infra/db";

type Role = "USER" | "COUNSELLOR" | "ADMIN";

function tokenFrom(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function requireUser(req: Request, roles: Role[] = ["USER"]): Promise<TokenUser> {
  const token = tokenFrom(req);
  if (!token) throw new ApiError(401, "Login required: send the header Authorization: Bearer <token>");
  const user = await verifyToken(token);
  if (!user) throw new ApiError(401, "Invalid or expired token");
  if (!roles.includes(user.role as Role)) throw new ApiError(403, `Role ${user.role} cannot use this endpoint`);
  return user;
}

/**
 * For server components (pages): the logged-in user's profile, or null.
 * React's cache() runs the lookup once per request: the layout, the page and the top bar all
 * ask for the user, but only the first call reaches the database.
 */
export const currentUser = cache(async () => {
  const store = await cookies();
  const session = await verifyToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, email: true, role: true, lifeStage: true },
  });
});

/**
 * For pages: the logged-in user's profile. The proxy only checks the token's signature, so a token
 * whose user no longer exists (e.g. after `npm run db:seed` recreates the users) reaches here as null:
 * send the browser to /api/auth/expired, which clears the cookie and opens /login.
 */
export async function pageUser() {
  const user = await currentUser();
  if (!user) redirect("/api/auth/expired");
  return user;
}

/**
 * For /api/cron/* routes: Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
 * If CRON_SECRET is not set we refuse every call, otherwise "Bearer undefined" would be accepted.
 */
export function requireCron(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) throw new ApiError(500, "CRON_SECRET is not configured");
  if (req.headers.get("authorization") !== `Bearer ${expected}`) throw new ApiError(401, "Invalid cron secret");
}
