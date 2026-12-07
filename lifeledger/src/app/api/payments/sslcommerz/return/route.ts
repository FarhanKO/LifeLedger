// POST /api/payments/sslcommerz/return — where SSLCommerz sends the browser back (success, fail or cancel URL).
// It runs the same validated check as the IPN (whichever arrives first confirms; the other is a no-op),
// then redirects to the session page.
import * as consultations from "@/server/modules/consultations/service";
import { ipnSchema } from "@/server/modules/consultations/schemas";

// A relative Location keeps the browser on whatever host it came from (localhost, 127.0.0.1 or the deployed domain).
const redirectTo = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

export async function POST(req: Request) {
  const form = ipnSchema.safeParse(Object.fromEntries((await req.formData()).entries()));
  if (!form.success) return redirectTo("/sessions?payment=failed");
  let paid = false;
  try {
    paid = Boolean((await consultations.ipn(form.data)).paid ?? true);
  } catch {
    paid = false; // validation failed: the booking stays "Awaiting payment"
  }
  const bookingId = await consultations.bookingIdForTran(form.data.tran_id);
  return redirectTo(`/sessions?id=${bookingId ?? ""}&payment=${paid ? "success" : "failed"}`);
}
