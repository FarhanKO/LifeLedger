// GET /api/admin/counsellors — counsellor applications (pending first) for credential checks.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await counsellors.applications());
});
