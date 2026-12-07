// GET  /api/recovery — Recovery Mode status: progress back to the pre-shock savings + the weekly checklist.
// POST /api/recovery — activate Recovery Mode from a saved scenario ({ scenarioId }) or a real event ({ event: "JOB_LOSS" }).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { activateRecoverySchema } from "@/server/modules/shock/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await shock.recoveryStatus(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await shock.activateRecovery(user.id, activateRecoverySchema.parse(await readJson(req))), 201);
});
