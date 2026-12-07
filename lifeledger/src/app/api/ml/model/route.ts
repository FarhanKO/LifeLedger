// GET /api/ml/model — the model card: training data (size and source), each model's weights and its test results.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as ml from "@/server/modules/ml/service";

export const GET = handle(async (req) => {
  await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  return json(await ml.modelCard());
});
