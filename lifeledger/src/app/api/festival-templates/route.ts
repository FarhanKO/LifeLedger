// GET /api/festival-templates — festival sizes (Small / Moderate / Big): cost split, name keywords and a typical cost for this user.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await budget.festivalTemplates(user.id));
});
