// PATCH /api/forum/replies/:id/accept — the poster marks (or unmarks) the most helpful answer.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await forum.accept(user.id, (await params).id));
});
