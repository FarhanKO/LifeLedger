// POST   /api/calendar/connect — connect Google Calendar (google mode returns the OAuth consent URL).
// DELETE /api/calendar/connect — disconnect and remove the synced events.
// Counsellors (to host their own sessions' Meet) and the admin (LifeLedger's account that hosts every
// session's Meet) connect here too.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";

const CAN_CONNECT = ["USER", "COUNSELLOR", "ADMIN"] as const;

export const POST = handle(async (req) => {
  const user = await requireUser(req, [...CAN_CONNECT]);
  return json(await bills.connectCalendar(user.id));
});

export const DELETE = handle(async (req) => {
  const user = await requireUser(req, [...CAN_CONNECT]);
  return json(await bills.disconnectCalendar(user.id));
});
