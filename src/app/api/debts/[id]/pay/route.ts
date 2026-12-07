// POST /api/debts/:id/pay — pay the installment (through the calendar) or { extra: true, amount } straight to principal.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { payDebtSchema } from "@/server/modules/debt/schemas";
import "@/server/container"; // real-time risk check on new transactions

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = payDebtSchema.parse(await readJson(req));
  return json(await debt.pay(user.id, (await params).id, input), 201);
});
