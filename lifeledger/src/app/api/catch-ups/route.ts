// GET /api/catch-ups — catch-up plans created by the overspend rebalancer, with progress.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await budget.listCatchUps(user.id));
});
