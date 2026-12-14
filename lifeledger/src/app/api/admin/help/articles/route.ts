// GET  /api/admin/help/articles — every Help Center article (drafts too) with "helpful" counts.
// POST /api/admin/help/articles — write a new article.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { articleSchema } from "@/server/modules/support/schemas";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await support.adminArticles());
});

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await support.createArticle(articleSchema.parse(await readJson(req))), 201);
});
