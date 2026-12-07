// GET /api/ml/insight — the signed-in user's ML insight: this month's and next month's spending forecast,
// the chance of spending more than they earn, and how they compare with the 40 most similar households.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as ml from "@/server/modules/ml/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await ml.insight(user.id));
});
