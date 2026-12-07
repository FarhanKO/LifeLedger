// PATCH  /api/recurring/:id — pause ({ "active": false }) or resume a monthly rule.
// DELETE /api/recurring/:id — remove the rule (entries it already posted stay).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateRecurringSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { active } = updateRecurringSchema.parse(await readJson(req));
  return json(await tracker.setRecurringActive(user.id, (await params).id, active));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tracker.deleteRecurring(user.id, (await params).id));
});
