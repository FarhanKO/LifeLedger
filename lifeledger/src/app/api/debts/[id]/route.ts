// GET    /api/debts/:id — one debt with its latest payments.
// PATCH  /api/debts/:id — rename, change lender, rate or installment (the calendar bill follows).
// DELETE /api/debts/:id — remove it; payments stay in the tracker, the installment bill is paused.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { updateDebtSchema } from "@/server/modules/debt/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await debt.get(user.id, (await params).id));
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateDebtSchema.parse(await readJson(req));
  return json(await debt.update(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await debt.remove(user.id, (await params).id));
});
