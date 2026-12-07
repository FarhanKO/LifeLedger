// POST /api/shock/simulate — project 12 months under combined shocks (nothing is saved).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { simulateSchema } from "@/server/modules/shock/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { shocks } = simulateSchema.parse(await readJson(req));
  return json(await shock.run(user.id, shocks));
});
