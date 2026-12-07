// GET /api/health — financial health indicators: savings rate, essentials ratio, DTI, budget adherence, fund, resilience.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await cashflow.health(user.id));
});
