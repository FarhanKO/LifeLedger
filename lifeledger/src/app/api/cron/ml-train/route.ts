// GET /api/cron/ml-train — weekly (Sunday 02:00 Dhaka): retrain the ML models from the stored dataset.
// Protected by CRON_SECRET instead of a user token.
import { handle, json } from "@/server/core/http";
import { requireCron } from "@/server/engine/policy/auth";
import * as ml from "@/server/modules/ml/service";

const run = handle(async (req) => {
  requireCron(req);
  return json(await ml.train());
});

export { run as GET, run as POST };
