// GET /api/cron/news — daily 05:00 (Dhaka): fetch Bangladeshi business news from NewsData.io into NewsArticle.
// Protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json } from "@/server/core/http";
import * as insights from "@/server/engine/insights/service";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  return json(await insights.refreshNews());
});

export { run as GET, run as POST };
