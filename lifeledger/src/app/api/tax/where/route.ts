// GET /api/tax/where — Where to Invest: providers, rates, minimums, lock-in and documents for each option.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(await tax.whereToInvest());
});
