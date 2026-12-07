// POST /api/goals/:id/contribute — put money towards a goal (a Goals-bucket expense in the tracker).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as goals from "@/server/modules/goals/service";
import { contributeSchema } from "@/server/modules/goals/schemas";
import "@/server/container"; // real-time risk check on new transactions

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = contributeSchema.parse(await readJson(req));
  return json(await goals.contribute(user.id, (await params).id, input), 201);
});
