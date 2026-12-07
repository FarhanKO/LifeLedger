// POST /api/emergency-fund/contributions — "Add to fund": money moves from a wallet into the fund (recorded in the tracker).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import { contributionSchema } from "@/server/modules/emergency/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { amount, walletId } = contributionSchema.parse(await readJson(req));
  return json(await emergency.contribute(user.id, amount, walletId), 201);
});
