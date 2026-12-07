// GET /api/bills/upcoming?days=30 — unpaid bills (overdue first) for the "Upcoming 30 days" list.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { upcomingQuerySchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { days } = upcomingQuerySchema.parse(readQuery(req));
  return json(await bills.upcoming(user.id, days));
});
