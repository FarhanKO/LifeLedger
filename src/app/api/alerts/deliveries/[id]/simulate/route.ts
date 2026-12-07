// POST /api/alerts/deliveries/:id/simulate — mock email mode only: { type: delivered | opened | bounced }
// goes through the same status update as Resend's real webhook.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import { simulateSchema } from "@/server/modules/alerts/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { type } = simulateSchema.parse(await readJson(req));
  return json(await alerts.simulateEvent(user.id, (await params).id, type));
});
