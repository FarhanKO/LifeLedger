// GET /api/alerts/latest — newest open alert; the service worker shows it after a push wakes it.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await alerts.latest(user.id));
});
