// POST /api/tax/investments — mark an investment as made (optionally against a goal).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { investmentSchema } from "@/server/modules/tax/schemas";
import "@/server/container"; // real-time risk check on new transactions

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = investmentSchema.parse(await readJson(req));
  return json(await tax.addInvestment(user.id, input), 201);
});
