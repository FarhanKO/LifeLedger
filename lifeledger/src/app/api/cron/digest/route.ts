// GET /api/cron/digest — Friday 09:00: the weekly email digest for users who turned it on.
// Protected by CRON_SECRET instead of a user token.
import { handle, json } from "@/server/core/http";
import { requireCron } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

const run = handle(async (req) => {
  requireCron(req);
  return json(await alerts.digestAll());
});

export { run as GET, run as POST };
