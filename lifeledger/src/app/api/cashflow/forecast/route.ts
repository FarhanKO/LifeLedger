// GET /api/cashflow/forecast — expected balance at the end of this month.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await cashflow.forecast(user.id));
});
