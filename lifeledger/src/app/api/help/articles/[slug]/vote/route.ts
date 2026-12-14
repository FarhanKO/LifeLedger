// POST /api/help/articles/:slug/vote { helpful: true|false } — "Was this helpful?" (one answer per person; can change).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { voteSchema } from "@/server/modules/support/schemas";

export const POST = handle<{ params: Promise<{ slug: string }> }>(async (req, { params }) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  const { helpful } = voteSchema.parse(await readJson(req));
  return json(await support.vote(user, (await params).slug, helpful));
});
