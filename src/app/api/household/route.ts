// GET  /api/household — my household: members, balances, settle-up, shared expenses, budget, goals, activity; or my invitations.
// POST /api/household — { name } start a household (you become the Owner).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { createHouseholdSchema } from "@/server/modules/household/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await household.overview(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { name } = createHouseholdSchema.parse(await readJson(req));
  return json(await household.create(user.id, name), 201);
});
