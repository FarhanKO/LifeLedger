// GET /api/bills/balance-check?before=2026-12-01 — do the bills due before payday exceed what the wallets hold?
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { balanceQuerySchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { before } = balanceQuerySchema.parse(readQuery(req));
  return json(await bills.balanceCheck(user.id, before));
});
