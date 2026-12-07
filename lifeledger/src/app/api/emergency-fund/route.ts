// GET /api/emergency-fund — personal target (3 + dependents + irregular months), progress, gap, monthly saving.
//   Inputs come from the latest assessment and the tracker; the response says where each one came from.
// PUT /api/emergency-fund — set the opening balance (money already in the fund before tracking started).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import { profileSchema } from "@/server/modules/emergency/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.overview(user.id));
});

export const PUT = handle(async (req) => {
  const user = await requireUser(req);
  const { openingBalance } = profileSchema.parse(await readJson(req));
  return json(await emergency.setOpeningBalance(user.id, openingBalance));
});
