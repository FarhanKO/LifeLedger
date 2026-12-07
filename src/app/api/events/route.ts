// GET  /api/events — big upcoming expenses with countdown, set-aside plan and reminders.
// POST /api/events — add a big event (wedding, Eid, admission fee…).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { createEventSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.listEvents(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createEventSchema.parse(await readJson(req));
  return json(await bills.createEvent(user.id, input), 201);
});
