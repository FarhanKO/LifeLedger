// GET /api/alerts/count — unread alerts (the bell in the top bar).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json({ unread: await alerts.unreadCount(user.id) });
});
