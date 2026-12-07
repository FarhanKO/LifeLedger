// PATCH  /api/alerts/:id — { read: true } mark one alert as read.
// DELETE /api/alerts/:id — dismiss it.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import { alertPatchSchema } from "@/server/modules/alerts/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  alertPatchSchema.parse(await readJson(req));
  return json(await alerts.markRead(user.id, (await params).id));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await alerts.dismiss(user.id, (await params).id));
});
