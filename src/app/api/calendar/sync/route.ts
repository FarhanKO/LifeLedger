// POST /api/calendar/sync — push every bill (recurring event) and big event to Google Calendar.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.syncCalendar(user.id));
});
