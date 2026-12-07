// DELETE /api/tax/investments/:id — remove an investment entry.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tax.deleteInvestment(user.id, (await params).id));
});
