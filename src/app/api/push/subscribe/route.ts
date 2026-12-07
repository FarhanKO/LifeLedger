// POST   /api/push/subscribe — save this browser's Web Push subscription.
// DELETE /api/push/subscribe — { endpoint } stop push on this browser.
import { z } from "zod";
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import { pushSubscriptionSchema } from "@/server/modules/alerts/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const sub = pushSubscriptionSchema.parse(await readJson(req));
  return json(await alerts.subscribePush(user.id, sub), 201);
});

export const DELETE = handle(async (req) => {
  const user = await requireUser(req);
  const { endpoint } = z.object({ endpoint: z.string().min(1) }).parse(await readJson(req));
  return json(await alerts.unsubscribePush(user.id, endpoint));
});
