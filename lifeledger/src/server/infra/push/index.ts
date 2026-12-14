// Web Push adapter (Member 3 · Taufiqur). PUSH_MODE=mock records the push without sending (offline, no keys).
// PUSH_MODE=live sends a VAPID-signed push with no payload ("tickle"): the browser's service worker (public/sw.js)
// then fetches the newest alert from our API and shows it. No payload = no message encryption needed.
import { importJWK, SignJWT } from "jose";

export const pushMode = () => (process.env.PUSH_MODE === "live" && process.env.VAPID_PRIVATE_KEY ? "live" : "mock");

export const vapidPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;

/** The VAPID key pair as a JWK: the public key is 0x04 + x (32 bytes) + y (32 bytes), base64url. */
async function signingKey() {
  const pub = Buffer.from(vapidPublicKey() ?? "", "base64url");
  return importJWK(
    { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33, 65).toString("base64url"), d: process.env.VAPID_PRIVATE_KEY },
    "ES256",
  );
}

/** Wake one browser subscription. Returns the HTTP status (404/410 = the subscription is gone). */
export async function sendPush(endpoint: string): Promise<{ status: number; mode: "mock" | "live" }> {
  if (pushMode() === "mock") return { status: 201, mode: "mock" };
  const audience = new URL(endpoint).origin;
  const jwt = await new SignJWT({ aud: audience, sub: process.env.VAPID_SUBJECT ?? "mailto:alerts@lifeledger.test" })
    .setProtectedHeader({ alg: "ES256", typ: "JWT" })
    .setExpirationTime("12h")
    .sign(await signingKey());
  const res = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `vapid t=${jwt}, k=${vapidPublicKey()}`, TTL: "3600", Urgency: "high", "Content-Length": "0" },
  });
  return { status: res.status, mode: "live" };
}
