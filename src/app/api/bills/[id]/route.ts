// PATCH  /api/bills/:id — edit a bill (its calendar event is updated through the stored event id).
// DELETE /api/bills/:id — delete a bill and remove its calendar event.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateBillSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateBillSchema.parse(await readJson(req));
  return json(await bills.updateBill(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await bills.deleteBill(user.id, (await params).id));
});
