// GET /api/help/articles/:slug — one article as text blocks, with "Was this helpful?" counts and related articles.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";

export const GET = handle<{ params: Promise<{ slug: string }> }>(async (req, { params }) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  return json(await support.article(user, (await params).slug));
});
