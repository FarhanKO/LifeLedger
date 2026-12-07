// GET /api/calendar/status — is Google Calendar connected, how many bills are synced, which reminders.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.calendarStatus(user.id));
});
