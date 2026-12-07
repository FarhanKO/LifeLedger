// GET /api/bills/calendar?month=2026-11 — month grid (weeks start Sunday) with paid/due/overdue bills and big events.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { calendarQuerySchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { month } = calendarQuerySchema.parse(readQuery(req));
  return json(await bills.calendarMonth(user.id, month));
});
