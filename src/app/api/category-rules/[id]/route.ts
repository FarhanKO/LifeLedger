// PATCH  /api/category-rules/:id — "Keep rule" (body { "status": "KEPT" }).
// DELETE /api/category-rules/:id — "Undo": forget the learned rule.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateRuleSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  updateRuleSchema.parse(await readJson(req));
  return json(await tracker.keepRule(user.id, (await params).id));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tracker.undoRule(user.id, (await params).id));
});
