// Email adapter (Member 3 · Taufiqur). EMAIL_MODE=mock records the email without sending (offline, no key).
// EMAIL_MODE=resend sends it with the Resend REST API; Resend's webhooks later report delivered / opened / bounced.
import { createHmac, timingSafeEqual } from "node:crypto";

export const emailMode = () => (process.env.EMAIL_MODE === "resend" ? "resend" : "mock");

export type Email = { to: string; subject: string; text: string; html: string };

/** Sends one email and returns the provider's id (the webhook finds the delivery row by it). */
export async function sendEmail(email: Email): Promise<{ id: string; mode: "mock" | "resend" }> {
  if (emailMode() === "mock") return { id: `mock_${crypto.randomUUID().slice(0, 12)}`, mode: "mock" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "LifeLedger <onboarding@resend.dev>", to: [email.to], subject: email.subject, text: email.text, html: email.html }),
  });
  const body = (await res.json()) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? "no id"}`);
  return { id: body.id, mode: "resend" };
}

/**
 * Checks a Resend (Svix) webhook signature: HMAC-SHA256 of "id.timestamp.body" with the base64 part of the
 * whsec_… secret must equal one of the "v1,<signature>" values. Old timestamps (over 5 minutes) are refused.
 */
export function verifyWebhook(headers: Headers, body: string): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!secret || !id || !timestamp || !signatures) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((part) => {
    const given = Buffer.from(part.split(",")[1] ?? "", "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
