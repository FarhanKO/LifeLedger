// DELETE /api/household/goals/:id — Owner deletes a shared goal.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await household.deleteSharedGoal(user.id, (await params).id));
});
