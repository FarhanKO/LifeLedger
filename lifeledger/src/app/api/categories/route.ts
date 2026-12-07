// GET /api/categories — income and expense categories with their default money bucket.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(await tracker.listCategories());
});
