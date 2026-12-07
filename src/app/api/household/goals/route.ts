// POST /api/household/goals — { name, target, targetDate } a goal the household saves for together.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { sharedGoalSchema } from "@/server/modules/household/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = sharedGoalSchema.parse(await readJson(req));
  return json(await household.createSharedGoal(user.id, input), 201);
});
