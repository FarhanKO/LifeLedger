// GET  /api/assessment — latest assessment snapshot with the Financial Snapshot and top priorities.
// POST /api/assessment — start a new draft version (copies the latest answers).
import { ApiError, handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const latest = await onboarding.latest(user.id);
  if (!latest) throw new ApiError(404, "No assessment yet — POST /api/assessment to start");
  return json(latest);
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await onboarding.startDraft(user.id), 201);
});
