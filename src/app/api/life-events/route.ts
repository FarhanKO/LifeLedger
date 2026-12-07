// GET  /api/life-events — saved plans (with verdicts) and the event templates.
// POST /api/life-events — save a plan.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";
import { planSchema } from "@/server/modules/lifeevents/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await lifeevents.list(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = planSchema.parse(await readJson(req));
  return json(await lifeevents.create(user.id, input), 201);
});
