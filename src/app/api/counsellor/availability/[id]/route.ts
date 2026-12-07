// DELETE /api/counsellor/availability/:id — stop offering a weekly time (open slots go; booked ones stay).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await counsellors.removeAvailability(user.id, (await params).id));
});
