// DELETE /api/remittances/:id — delete it (an income recorded here leaves the tracker too).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await household.deleteRemittance(user.id, (await params).id));
});
