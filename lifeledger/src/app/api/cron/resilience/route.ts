// POST /api/cron/resilience — stores this month's Resilience Score for every user (Vercel Cron, 1st of the month).
// Protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json, readQuery } from "@/server/core/http";
import * as emergency from "@/server/modules/emergency/service";
import { snapshotSchema } from "@/server/modules/emergency/schemas";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  const { month } = snapshotSchema.parse(readQuery(req));
  return json(await emergency.snapshotAll(month));
});

export { run as GET, run as POST };
