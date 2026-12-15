// POST /api/calendar/sync — push every bill (recurring event), big event, goal deadline, life event, festival
//   and IOU due date to Google Calendar (the money calendar in the engine layer collects them).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as calendar from "@/server/engine/calendar/service";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await calendar.sync(user.id));
});
