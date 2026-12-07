// POST /api/bookings/:id/follow-up — after a completed session the counsellor proposes a paid follow-up.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { followUpSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  const input = followUpSchema.parse(await readJson(req));
  return json(await consultations.proposeFollowUp(user, (await params).id, input), 201);
});
