// POST /api/bookings/:id/cancel — cancel; at least 12 hours before = full refund.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { cancelSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  const { reason } = cancelSchema.parse(await readJson(req));
  return json(await consultations.cancel(user, (await params).id, reason));
});
