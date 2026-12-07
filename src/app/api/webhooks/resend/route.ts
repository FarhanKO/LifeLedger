// POST /api/webhooks/resend — Resend delivery events (delivered, opened, bounced…).
// In resend mode the Svix signature is verified with RESEND_WEBHOOK_SECRET; no user token.
import { handle, json } from "@/server/core/http";
import * as alerts from "@/server/modules/alerts/service";

export const POST = handle(async (req) => {
  const body = await req.text(); // the raw body is what was signed
  return json(await alerts.webhook(body, req.headers));
});
