// PATCH  /api/admin/help/articles/:id — edit an article (any fields; e.g. { published: false } hides it).
// DELETE /api/admin/help/articles/:id
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { articlePatchSchema } from "@/server/modules/support/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle<Ctx>(async (req, { params }) => {
  await requireUser(req, ["ADMIN"]);
  return json(await support.updateArticle((await params).id, articlePatchSchema.parse(await readJson(req))));
});

export const DELETE = handle<Ctx>(async (req, { params }) => {
  await requireUser(req, ["ADMIN"]);
  return json(await support.deleteArticle((await params).id));
});
