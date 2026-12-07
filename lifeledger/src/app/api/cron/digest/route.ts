// GET /api/cron/digest — Friday 09:00: the weekly email digest for users who turned it on.
// Protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json } from "@/server/core/http";
import * as alerts from "@/server/modules/alerts/service";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  return json(await alerts.digestAll());
});

export { run as GET, run as POST };
