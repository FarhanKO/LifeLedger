// GET /api/auth/expired — where pages send a browser whose session token points to a user that no longer
// exists (e.g. after a reseed): the cookie is cleared and the browser goes to /login. A session whose user
// still exists is left alone and sent home, so a link to this route cannot log anyone out.
import { homeFor } from "@/server/core/home";
import { SESSION_COOKIE } from "@/server/core/token";
import { currentUser } from "@/server/engine/policy/auth";

export async function GET() {
  const user = await currentUser();
  if (user) return new Response(null, { status: 303, headers: { Location: homeFor(user.role) } });
  return new Response(null, {
    status: 303,
    headers: { Location: "/login", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
  });
}
