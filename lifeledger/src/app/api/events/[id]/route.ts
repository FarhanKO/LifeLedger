// PATCH  /api/events/:id — change a big event (date, target, reminders…).
// DELETE /api/events/:id — remove it (and its calendar event).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateEventSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateEventSchema.parse(await readJson(req));
  return json(await bills.updateEvent(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await bills.deleteEvent(user.id, (await params).id));
});
