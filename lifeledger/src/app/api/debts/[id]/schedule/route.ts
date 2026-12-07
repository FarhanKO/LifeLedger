// GET /api/debts/:id/schedule — month-by-month amortization from today's balance.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await debt.schedule(user.id, (await params).id));
});
