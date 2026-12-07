// POST /api/budgets/:month/regenerate — rebuild the month with another life-stage template (locked lines stay locked).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { regenerateSchema } from "@/server/modules/budget/schemas";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { template } = regenerateSchema.parse(await readJson(req));
  return json(await budget.regenerate(user.id, monthString.parse((await params).month), template));
});
