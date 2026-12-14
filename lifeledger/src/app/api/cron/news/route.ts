// GET /api/cron/news — daily 05:00 (Dhaka): fetch Bangladeshi business news from NewsData.io into NewsArticle.
// Protected by CRON_SECRET instead of a user token.
import { handle, json } from "@/server/core/http";
import { requireCron } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

const run = handle(async (req) => {
  requireCron(req);
  return json(await insights.refreshNews());
});

export { run as GET, run as POST };
