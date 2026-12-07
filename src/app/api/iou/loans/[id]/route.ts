// DELETE /api/iou/loans/:id — delete a loan entry (its tracker transactions are kept).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await debt.deleteLoan(user.id, (await params).id));
});
