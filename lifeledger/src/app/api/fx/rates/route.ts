// GET /api/fx/rates — today's market rates in BDT (ExchangeRate API, cached daily; fixture in offline mode).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(await household.rates());
});
