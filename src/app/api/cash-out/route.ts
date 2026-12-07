// GET /api/cash-out?amount=20000 — the cheapest MFS cash-out (bKash, Nagad, Rocket; agent, ATM or bank).
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { cashOutQuerySchema } from "@/server/modules/household/schemas";

export const GET = handle(async (req) => {
  await requireUser(req);
  const { amount } = cashOutQuerySchema.parse(readQuery(req));
  return json(await household.cashOut(amount));
});
