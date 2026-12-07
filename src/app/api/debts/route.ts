// GET  /api/debts — formal debts with balances, payoff dates and debt-to-income.
// POST /api/debts — add a debt; its installment becomes a monthly bill in the Payment Calendar.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { createDebtSchema } from "@/server/modules/debt/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await debt.list(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createDebtSchema.parse(await readJson(req));
  return json(await debt.create(user.id, input), 201);
});
