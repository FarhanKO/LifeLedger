// POST /api/payments/sslcommerz/ipn — SSLCommerz calls this after a payment (form data; JSON also accepted).
// No user token: the payment is trusted only after the SSLCommerz validation API confirms the val_id.
import { handle, json } from "@/server/core/http";
import * as consultations from "@/server/modules/consultations/service";
import { ipnSchema } from "@/server/modules/consultations/schemas";

export const POST = handle(async (req) => {
  const type = req.headers.get("content-type") ?? "";
  const raw = type.includes("application/json") ? await req.json() : Object.fromEntries((await req.formData()).entries());
  return json(await consultations.ipn(ipnSchema.parse(raw)));
});
