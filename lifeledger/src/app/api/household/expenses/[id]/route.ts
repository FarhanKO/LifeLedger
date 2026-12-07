// DELETE /api/household/expenses/:id — payer or Owner deletes it; every share is reversed.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await household.deleteExpense(user.id, (await params).id));
});
