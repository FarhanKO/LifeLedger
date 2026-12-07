// POST /api/forum/posts/:id/replies — reply; an approved counsellor's reply carries the Verified Counsellor badge.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { replySchema } from "@/server/modules/forum/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  const { body } = replySchema.parse(await readJson(req));
  return json(await forum.reply(user, (await params).id, body), 201);
});
