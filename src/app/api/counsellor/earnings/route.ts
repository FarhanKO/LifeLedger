// GET /api/counsellor/earnings — each paid fee minus the platform commission, with totals.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await consultations.earningsFor(user));
});
