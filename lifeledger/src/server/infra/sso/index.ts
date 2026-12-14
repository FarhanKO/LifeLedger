// "Continue with Google" sign-in adapter (OpenID Connect, authorization-code flow).
// SSO_MODE=google → Google's real consent screen. Otherwise a mock twin: our own /mock-google page stands in
// for Google, so local runs and CI need no keys. The mock is switched off in production (anyone could type
// any email there), so a deployment without Google keys simply hides the button.
import { decodeJwt, jwtVerify, SignJWT } from "jose";

export type SsoMode = "google" | "mock" | "off";

/** What we learn about the person from Google (or from the mock page). */
export type GoogleProfile = { googleId: string; email: string; name: string; emailVerified: boolean };

export function ssoMode(): SsoMode {
  if (process.env.SSO_MODE === "google") return "google";
  return process.env.NODE_ENV === "production" ? "off" : "mock";
}

/** Google must send the user back to exactly this address (it is registered in the Google Cloud console). */
const redirectUri = () => `${process.env.APP_URL}/api/auth/google/callback`;

/**
 * Where the browser goes to sign in. `state` is a random value we also keep in a cookie; the callback
 * checks they match, so nobody can trick a browser into finishing someone else's sign-in.
 */
export function signInUrl(state: string): string {
  if (ssoMode() === "mock") return `/mock-google?state=${encodeURIComponent(state)}`;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile", // only who they are — no calendar access is asked for here
    prompt: "select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Trades the one-time code from the callback for the person's Google profile. */
export async function profileFromCode(code: string): Promise<GoogleProfile> {
  return ssoMode() === "google" ? googleProfile(code) : mockProfile(code);
}

// ── Real Google ──

async function googleProfile(code: string): Promise<GoogleProfile> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Google sent no id_token");
  // The id_token came straight from Google's token endpoint over HTTPS, so (per OpenID Connect Core §3.1.3.7)
  // TLS already proves who issued it; we still check it was issued to OUR app and has not expired.
  const claims = decodeJwt(id_token);
  const issuerOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  if (!issuerOk || claims.aud !== process.env.GOOGLE_CLIENT_ID || !claims.exp || claims.exp * 1000 < Date.now()) {
    throw new Error("Google id_token is not for this app or has expired");
  }
  return {
    googleId: String(claims.sub),
    email: String(claims.email ?? ""),
    name: String(claims.name ?? claims.email ?? "LifeLedger user"),
    emailVerified: claims.email_verified === true,
  };
}

// ── Mock twin ──
// The mock page's "code" is a short-lived token signed with AUTH_SECRET, so only our own page can make one.

const mockSecret = () => new TextEncoder().encode(`${process.env.AUTH_SECRET ?? "dev-only-secret-change-me"}:mock-google`);

/** Used by POST /api/auth/google/mock: turns what was typed on the mock page into a one-time code. */
export async function mockCode(email: string, name: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  return new SignJWT({ email: normalized, name: name.trim() || normalized.split("@")[0] })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(`mock-${normalized}`) // a stable fake Google id per email
    .setExpirationTime("2m")
    .sign(mockSecret());
}

async function mockProfile(code: string): Promise<GoogleProfile> {
  const { payload } = await jwtVerify(code, mockSecret()); // throws on a forged or expired code
  return { googleId: String(payload.sub), email: String(payload.email), name: String(payload.name), emailVerified: true };
}
