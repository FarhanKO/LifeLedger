// GET /api/emergency-fund — personal target (3 + dependents + irregular months), progress, gap, monthly saving.
//   Inputs come from the latest assessment and the tracker; the response says where each one came from.
// PUT /api/emergency-fund — set the opening balance (money already in the fund before tracking started),
//   or the user's own plan: { customTarget: amount | null, planMonths }.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import { planSchema, profileSchema } from "@/server/modules/emergency/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.overview(user.id));
});

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const body = await readJson(req);
  // A body with planMonths is the user's own plan; otherwise it is the opening balance.
  if (body && typeof body === "object" && "planMonths" in body) return json(await emergency.setPlan(user.id, planSchema.parse(body)));
  const { openingBalance } = profileSchema.parse(body);
  return json(await emergency.setOpeningBalance(user.id, openingBalance));
});
