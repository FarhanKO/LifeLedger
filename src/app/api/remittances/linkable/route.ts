// GET /api/remittances/linkable — recent incomes that can be linked instead of entered twice.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await household.linkableIncomes(user.id));
});
