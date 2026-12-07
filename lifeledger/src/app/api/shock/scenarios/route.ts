// GET  /api/shock/scenarios — saved scenarios (at most three) with their headline results.
// POST /api/shock/scenarios — save a named scenario and return its full results (409 when three are saved).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { saveScenarioSchema } from "@/server/modules/shock/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await shock.list(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await shock.save(user.id, saveScenarioSchema.parse(await readJson(req))), 201);
});
