// PATCH  /api/admin/mfs-fees/:id — edit a fee tier.
// DELETE /api/admin/mfs-fees/:id — remove it.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { mfsFeeSchema } from "@/server/modules/household/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const patch = mfsFeeSchema.partial().parse(await readJson(req));
  return json(await household.updateFee((await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  return json(await household.deleteFee((await params).id));
});
