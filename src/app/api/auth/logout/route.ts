// POST /api/auth/logout — clears the session cookie.
import { json } from "@/server/core/http";
import { SESSION_COOKIE } from "@/server/core/token";

export async function POST() {
  const res = json({ loggedOut: true });
  res.headers.set("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
