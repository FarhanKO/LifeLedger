// PUT /api/household/budget — { categoryName, monthlyLimit } set a shared budget line.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { budgetLineSchema } from "@/server/modules/household/schemas";

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const input = budgetLineSchema.parse(await readJson(req));
  return json(await household.setBudgetLine(user.id, input));
});
