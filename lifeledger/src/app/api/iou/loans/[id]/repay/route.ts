// POST /api/iou/loans/:id/repay — a full or partial repayment; the loan settles when everything is back.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { repaySchema } from "@/server/modules/debt/schemas";
import "@/server/container"; // real-time risk check on new transactions

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = repaySchema.parse(await readJson(req));
  return json(await debt.repay(user.id, (await params).id, input), 201);
});
