// GET /api/assessment/versions — every saved version, newest first.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await onboarding.versions(user.id));
});
