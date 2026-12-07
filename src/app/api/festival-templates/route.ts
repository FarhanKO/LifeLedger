// GET /api/festival-templates — festival cost templates (Eid-ul-Fitr: shopping, travel, Salami/Eidi, gifts…).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(await budget.festivalTemplates());
});
