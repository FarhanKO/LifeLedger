// PUT /api/debts/order — { ids: [...] } the user's own order for the Custom strategy.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { orderSchema } from "@/server/modules/debt/schemas";

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const { ids } = orderSchema.parse(await readJson(req));
  return json(await debt.setOrder(user.id, ids));
});
