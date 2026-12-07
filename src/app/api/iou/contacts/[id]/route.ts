// PATCH  /api/iou/contacts/:id — edit name, phone or relation.
// DELETE /api/iou/contacts/:id — delete the contact and their loans (tracker history stays).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { updateContactSchema } from "@/server/modules/debt/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateContactSchema.parse(await readJson(req));
  return json(await debt.updateContact(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await debt.deleteContact(user.id, (await params).id));
});
