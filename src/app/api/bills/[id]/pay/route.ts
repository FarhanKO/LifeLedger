// POST /api/bills/:id/pay — "Mark paid": records the expense in the tracker and updates the wallet balance.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { payBillSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";
import "@/server/container"; // real-time risk check on new transactions

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = payBillSchema.parse(await readJson(req));
  return json(await bills.payBill(user.id, (await params).id, input), 201);
});
