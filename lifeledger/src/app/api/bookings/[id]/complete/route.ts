// POST /api/bookings/:id/complete — the counsellor marks a confirmed session as held (the user can then rate it).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await consultations.complete(user, (await params).id));
});
