// PATCH /api/bookings/:id/respond — the counsellor accepts, declines or proposes a new time (slotId).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { respondSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await consultations.respond(user, (await params).id, respondSchema.parse(await readJson(req))));
});
