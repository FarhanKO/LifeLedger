// POST /api/recovery/:id/stop — turn Recovery Mode off early and undo it (the normal plan is put back; the plan stays in the history).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await shock.stopRecovery(user.id, (await params).id));
});
