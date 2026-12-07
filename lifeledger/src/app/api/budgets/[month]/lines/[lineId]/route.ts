// PATCH /api/budgets/:month/lines/:lineId — change what is planned for a line, or lock it (non-negotiable).
// "Spent" is not editable: it is read from the month's tracker transactions.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { updateLineSchema } from "@/server/modules/budget/schemas";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string; lineId: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { month, lineId } = await params;
  const patch = updateLineSchema.parse(await readJson(req));
  return json(await budget.updateLine(user.id, monthString.parse(month), lineId, patch));
});
