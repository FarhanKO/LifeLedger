// GET    /api/shock/scenarios/:id — full analytical results + recovery tiers.
// PATCH  /api/shock/scenarios/:id — rename it or change its shocks.
// DELETE /api/shock/scenarios/:id — delete the scenario.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { updateScenarioSchema } from "@/server/modules/shock/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await shock.get(user.id, (await params).id));
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateScenarioSchema.parse(await readJson(req));
  return json(await shock.update(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await shock.remove(user.id, (await params).id));
});
