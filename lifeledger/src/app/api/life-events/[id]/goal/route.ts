// POST /api/life-events/:id/goal — save the event as a savings goal (inflation-adjusted target).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await lifeevents.saveAsGoal(user.id, (await params).id), 201);
});
