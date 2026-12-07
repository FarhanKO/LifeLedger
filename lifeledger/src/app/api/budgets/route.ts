// GET  /api/budgets — the months you have a budget for.
// POST /api/budgets — generate a month's budget from the assessment + the last three months of real spending.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { generateBudgetSchema } from "@/server/modules/budget/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await budget.listBudgets(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { month, template } = generateBudgetSchema.parse(await readJson(req));
  return json(await budget.generate(user.id, month, template), 201);
});
