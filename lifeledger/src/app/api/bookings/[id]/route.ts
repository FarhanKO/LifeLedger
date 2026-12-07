// GET /api/bookings/:id — session detail: status timeline, Meet link, payment, action plan.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await consultations.detail(user, (await params).id));
});
