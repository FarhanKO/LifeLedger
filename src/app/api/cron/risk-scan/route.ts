// GET /api/cron/risk-scan — daily 07:00: run the risk detectors for every user and send held alerts.
// Protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json } from "@/server/core/http";
import * as alerts from "@/server/modules/alerts/service";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  return json(await alerts.scanAll());
});

export { run as GET, run as POST };
