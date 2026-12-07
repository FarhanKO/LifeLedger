// GET /api/resilience — Financial Resilience Score with its four weighted parts and the best single action.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.score(user.id));
});
