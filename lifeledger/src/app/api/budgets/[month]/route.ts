// GET    /api/budgets/:month — plan in priority order, budget-versus-actual from the tracker, daily allowance.
// PATCH  /api/budgets/:month — how hard the rebalancer may cut a line ({ "maxCutPct": 10–20 }).
// DELETE /api/budgets/:month — remove the month's plan (transactions are not touched).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { updateBudgetSchema } from "@/server/modules/budget/schemas";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await budget.getBudget(user.id, monthString.parse((await params).month)));
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateBudgetSchema.parse(await readJson(req));
  return json(await budget.updateBudget(user.id, monthString.parse((await params).month), patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await budget.deleteBudget(user.id, monthString.parse((await params).month)));
});
