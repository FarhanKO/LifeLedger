// POST /api/iou/loans — record money lent or borrowed (with a wallet, the cash movement goes to the tracker).
// Lending is checked against the safe-to-lend limit and the borrower's trust score.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { createLoanSchema } from "@/server/modules/debt/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createLoanSchema.parse(await readJson(req));
  return json(await debt.createLoan(user.id, input), 201);
});
