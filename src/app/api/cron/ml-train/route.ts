// GET /api/cron/ml-train — weekly (Sunday 02:00 Dhaka): retrain the ML models from the stored dataset.
// Protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json } from "@/server/core/http";
import * as ml from "@/server/modules/ml/service";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  return json(await ml.train());
});

export { run as GET, run as POST };
