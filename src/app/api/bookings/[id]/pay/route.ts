// POST /api/bookings/:id/pay — start the SSLCommerz payment (bKash, Nagad or card).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { paySchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { method } = paySchema.parse(await readJson(req));
  return json(await consultations.pay(user, (await params).id, method));
});
