// POST /api/budgets/:month/surplus — share income received above the plan: emergency fund → goals → personal.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await budget.applySurplus(user.id, monthString.parse((await params).month)));
});
