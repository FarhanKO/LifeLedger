// GET /api/budget-templates — life-stage budget templates (admin reference data).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(await budget.listTemplates());
});
