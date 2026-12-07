// POST /api/forum/posts/:id/report — report a post for admin review.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { reportSchema } from "@/server/modules/forum/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  const { reason } = reportSchema.parse(await readJson(req));
  return json(await forum.report(user.id, (await params).id, reason), 201);
});
