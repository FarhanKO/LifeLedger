// GET /api/emergency-fund/explain — "Explain this": plain-language text built from the analyzer's own numbers.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.explain(user.id));
});
