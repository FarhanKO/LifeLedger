// GET  /api/alerts — every open alert in sections (spending, bills, debt, fund, goals), recent email/push
//                   deliveries, preferences and channel modes. The bell popup and the /alerts page read it.
// POST /api/alerts — run the risk check now (the same detectors as the daily scan).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await alerts.list(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await alerts.scan(user.id), 201);
});
