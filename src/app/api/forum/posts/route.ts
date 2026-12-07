// GET  /api/forum/posts?board=Freelancing&q=upwork — search and filter community posts.
// POST /api/forum/posts — ask a question (anonymous by default).
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { forumQuerySchema, postSchema } from "@/server/modules/forum/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await forum.posts(user.id, forumQuerySchema.parse(readQuery(req))));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await forum.createPost(user.id, postSchema.parse(await readJson(req))), 201);
});
