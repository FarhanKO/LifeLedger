// GET  /api/goals — goals, the "What should I do first?" waterfall, statuses and options.
// POST /api/goals — create a goal (marriage, education, travel, home, Hajj, gadget…).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as goals from "@/server/modules/goals/service";
import { createGoalSchema } from "@/server/modules/goals/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await goals.list(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createGoalSchema.parse(await readJson(req));
  return json(await goals.create(user.id, input), 201);
});
