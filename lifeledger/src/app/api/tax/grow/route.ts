// GET /api/tax/grow?monthly=5000&years=3 — idle vs invested after inflation, matched to goals and risk profile.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { growQuerySchema } from "@/server/modules/tax/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const q = growQuerySchema.parse(readQuery(req));
  return json(await tax.grow(user.id, q));
});
