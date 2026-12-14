// POST /api/auth/logout — clears the session cookie.
import { json } from "@/server/core/http";
import { CLEAR_SESSION_COOKIE } from "@/server/core/token";

export async function POST() {
  const res = json({ loggedOut: true });
  res.headers.set("Set-Cookie", CLEAR_SESSION_COOKIE);
  return res;
}
