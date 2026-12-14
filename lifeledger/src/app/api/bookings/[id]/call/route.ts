// POST /api/bookings/:id/call — the booked counsellor starts the session's Google Meet call (users get 403).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { startCallSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  const input = startCallSchema.parse(await readJson(req));
  return json(await consultations.startCall(user, (await params).id, input));
});
