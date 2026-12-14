// GET /api/recovery/history — every recovery plan that has ended (restored or turned off), newest first,
// with what each one paused or trimmed and its checklist, so the user can see what was activated.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await shock.recoveryHistory(user.id));
});
