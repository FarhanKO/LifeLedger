// GET /api/auth/google/callback — Google (or the mock page) sends the browser back here with ?code&state.
// We check `state` against our cookie, trade the code for the Google profile, then sign in, link the Google
// account to an existing account with the same email, or create a new USER account.
// Any problem goes back to /login?error=<code>; the login page turns the code into a sentence.
import { sessionCookie } from "@/server/core/token";
import { profileFromCode } from "@/server/infra/sso";
import * as accounts from "@/server/modules/accounts/service";
import { STATE_COOKIE, readCookie, redirect } from "../shared";

const CLEAR_STATE = `${STATE_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const fail = (code: string) => redirect(`/login?error=${code}`, [CLEAR_STATE]);

  if (url.searchParams.get("error")) return fail("google-cancelled"); // e.g. the person pressed Cancel on Google
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== readCookie(req, STATE_COOKIE)) return fail("google-state");

  try {
    const session = await accounts.googleSignIn(await profileFromCode(code));
    return redirect(session.home, [CLEAR_STATE, sessionCookie(session.token)]);
  } catch (err) {
    if (err instanceof accounts.GoogleSignInError) return fail(`google-${err.code}`);
    console.error(err);
    return fail("google-failed");
  }
}
