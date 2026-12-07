// PATCH  /api/goals/:id — change name, target, date or priority.
// DELETE /api/goals/:id — delete the goal (its contributions stay in the tracker).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as goals from "@/server/modules/goals/service";
import { updateGoalSchema } from "@/server/modules/goals/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateGoalSchema.parse(await readJson(req));
  return json(await goals.update(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await goals.remove(user.id, (await params).id));
});
