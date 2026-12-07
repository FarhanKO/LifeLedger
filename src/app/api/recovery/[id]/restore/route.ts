// POST /api/recovery/:id/restore — savings are back at the pre-shock level: restore the normal plan.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await shock.restore(user.id, (await params).id));
});
