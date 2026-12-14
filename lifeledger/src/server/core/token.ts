// Signed session tokens (JWT, HS256). The same token is used as the browser cookie
// and as "Authorization: Bearer <token>" from Postman.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "ll_session";

export type TokenUser = { id: string; role: string; name: string };

function secret() {
  const value = process.env.AUTH_SECRET;
  // A missing secret in production would let anyone forge a session with the well-known dev fallback.
  if (!value && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  return new TextEncoder().encode(value ?? "dev-only-secret-change-me");
}

export async function signToken(user: TokenUser): Promise<string> {
  return new SignJWT({ role: user.role, name: user.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}

/** Returns the user inside the token, or null when it is missing, forged or expired. */
export async function verifyToken(token: string | undefined | null): Promise<TokenUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { id: String(payload.sub), role: String(payload.role), name: String(payload.name) };
  } catch {
    return null;
  }
}

const WEEK_SECONDS = 7 * 24 * 3600;

// On an https deployment the cookie is marked Secure so the browser never sends it over plain http.
// Local development runs on http://localhost, where a Secure cookie would not be stored.
const COOKIE_FLAGS = `Path=/; HttpOnly; SameSite=Lax${process.env.APP_URL?.startsWith("https://") ? "; Secure" : ""}`;

/** The Set-Cookie value that logs the browser in with this token (7 days, same as the token itself). */
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${COOKIE_FLAGS}; Max-Age=${WEEK_SECONDS}`;
}

/** The Set-Cookie value that logs the browser out. */
export const CLEAR_SESSION_COOKIE = `${SESSION_COOKIE}=; ${COOKIE_FLAGS}; Max-Age=0`;
