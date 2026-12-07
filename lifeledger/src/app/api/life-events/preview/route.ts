// POST /api/life-events/preview — the cost, monthly saving and verdict for a plan, without saving it.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";
import { planSchema } from "@/server/modules/lifeevents/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = planSchema.parse(await readJson(req));
  return json(await lifeevents.preview(user.id, input));
});
