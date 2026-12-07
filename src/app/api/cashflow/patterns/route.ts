// GET /api/cashflow/patterns — weekend and payday spikes, categories above average, income stability.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await cashflow.patterns(user.id));
});
