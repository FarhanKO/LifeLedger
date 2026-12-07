// GET /api/tax — this fiscal year's tax estimate, rebate, what to invest and the 30 June deadline.
// PUT /api/tax — save income and taxpayer details (category, location) for the year.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { taxProfileSchema } from "@/server/modules/tax/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tax.planner(user.id));
});

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const input = taxProfileSchema.parse(await readJson(req));
  return json(await tax.saveProfile(user.id, input));
});
