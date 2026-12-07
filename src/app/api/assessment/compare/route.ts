// GET /api/assessment/compare?from=2&to=3 — what changed between two versions.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";
import { compareQuerySchema } from "@/server/modules/onboarding/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { from, to } = compareQuerySchema.parse(readQuery(req));
  return json(await onboarding.compare(user.id, from, to));
});
