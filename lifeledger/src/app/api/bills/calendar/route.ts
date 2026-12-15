// GET /api/bills/calendar?month=2026-11 — month grid (weeks start Sunday) with paid/due/overdue bills, big events,
//   goal deadlines, life events, festivals and IOU due dates; each day says which colour its box is.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { calendarQuerySchema } from "@/server/modules/bills/schemas";
import * as calendar from "@/server/engine/calendar/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { month } = calendarQuerySchema.parse(readQuery(req));
  return json(await calendar.month(user.id, month));
});
