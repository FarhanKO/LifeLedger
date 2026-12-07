// POST /api/budgets/:month/rebalance — overspend rebalancer.
// { "apply": false } previews the cuts; { "apply": true, "catchUpMonths": 1–3 } accepts them and
// turns whatever the cuts can't cover into a catch-up plan.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { rebalanceSchema } from "@/server/modules/budget/schemas";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { apply, catchUpMonths } = rebalanceSchema.parse(await readJson(req));
  return json(await budget.rebalance(user.id, monthString.parse((await params).month), apply, catchUpMonths));
});
