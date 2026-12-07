// POST /api/forum/votes — toggle my upvote on a post or a reply { targetId }.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { voteSchema } from "@/server/modules/forum/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await forum.vote(user.id, voteSchema.parse(await readJson(req)).targetId));
});
