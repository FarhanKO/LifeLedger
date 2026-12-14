// GET /api/cron/risk-scan — daily 07:00: run the risk detectors for every user and send held alerts.
// Protected by CRON_SECRET instead of a user token.
import { handle, json } from "@/server/core/http";
import { requireCron } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

const run = handle(async (req) => {
  requireCron(req);
  return json(await alerts.scanAll());
});

export { run as GET, run as POST };
