// GET /api/iou — the Dhar-Dena ledger: who owes me, whom I owe, and each contact's Lending Trust Score.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await debt.ledger(user.id));
});
