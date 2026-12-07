// GET /api/forum/posts/:id — one post with its replies (accepted answer first).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await forum.post(user.id, (await params).id));
});
