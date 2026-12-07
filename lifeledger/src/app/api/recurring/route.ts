// GET  /api/recurring — the user's monthly rules (salary, rent, auto-transfers) and when each runs next.
// POST /api/recurring — add a monthly rule; the cron job posts it on its day.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { createRecurringSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.listRecurring(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.createRecurring(user.id, createRecurringSchema.parse(await readJson(req))), 201);
});
