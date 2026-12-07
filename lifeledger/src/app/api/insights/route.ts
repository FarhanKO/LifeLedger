// GET /api/insights — Safe to Spend, Things to Know and the top three suggestions (all from backend rules).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await insights.dashboard(user.id));
});
