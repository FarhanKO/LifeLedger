// GET  /api/remittances — every foreign inflow with its yield vs the market rate, and channels ranked.
// POST /api/remittances — record one (the day's market rate comes from the ExchangeRate API cache).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { remittanceSchema } from "@/server/modules/household/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await household.remittances(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = remittanceSchema.parse(await readJson(req));
  return json(await household.addRemittance(user.id, input), 201);
});
