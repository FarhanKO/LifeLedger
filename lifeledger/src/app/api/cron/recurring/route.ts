// POST /api/cron/recurring — posts every recurring entry (retainer, salary, auto-transfer) that is due.
// Vercel Cron calls it daily at 00:10. It is protected by CRON_SECRET instead of a user token.
import { ApiError, handle, json, readQuery } from "@/server/core/http";
import { parseYmd } from "@/server/core/time";
import { runRecurringSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

const run = handle(async (req) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Invalid cron secret");
  const { asOf } = runRecurringSchema.parse(readQuery(req));
  return json(await tracker.runRecurring(asOf ? parseYmd(asOf) : undefined));
});

export { run as GET, run as POST };
