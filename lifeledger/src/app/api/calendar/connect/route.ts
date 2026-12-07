// POST   /api/calendar/connect — connect Google Calendar (google mode returns the OAuth consent URL).
// DELETE /api/calendar/connect — disconnect and remove the synced events.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.connectCalendar(user.id));
});

export const DELETE = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.disconnectCalendar(user.id));
});
