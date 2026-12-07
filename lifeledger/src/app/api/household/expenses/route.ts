// POST /api/household/expenses — add a shared expense I paid; split EQUAL, PERCENT or by INCOME.
// Every member's share is recorded in their own tracker.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { expenseSchema } from "@/server/modules/household/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = expenseSchema.parse(await readJson(req));
  return json(await household.addExpense(user.id, input), 201);
});
