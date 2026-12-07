// PUT /api/household/visibility — { visible: [income, budget, goals, emergencyFund, debts] } what I share with the household.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { visibilitySchema } from "@/server/modules/household/schemas";

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const { visible } = visibilitySchema.parse(await readJson(req));
  return json(await household.setVisibility(user.id, visible));
});
