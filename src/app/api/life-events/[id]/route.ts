// PATCH  /api/life-events/:id — change the date, components, monthly cost or savings.
// DELETE /api/life-events/:id — delete the plan.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";
import { planPatchSchema } from "@/server/modules/lifeevents/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = planPatchSchema.parse(await readJson(req));
  return json(await lifeevents.update(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await lifeevents.remove(user.id, (await params).id));
});
