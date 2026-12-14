// GET /api/auth/google — "Continue with Google": sends the browser to Google's consent screen
// (or to the /mock-google stand-in in SSO_MODE mock) with a random `state` that is also kept in a cookie.
import { signInUrl, ssoMode } from "@/server/infra/sso";
import { STATE_COOKIE, redirect } from "./shared";

export async function GET() {
  if (ssoMode() === "off") return redirect("/login?error=google-off");
  const state = crypto.randomUUID();
  // HttpOnly + SameSite=Lax: the cookie comes back on Google's redirect to our callback, and only there (Path).
  return redirect(signInUrl(state), [`${STATE_COOKIE}=${state}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600`]);
}
