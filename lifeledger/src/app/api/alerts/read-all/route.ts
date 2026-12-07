// POST /api/alerts/read-all — mark every alert as read.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await alerts.markAllRead(user.id));
});
