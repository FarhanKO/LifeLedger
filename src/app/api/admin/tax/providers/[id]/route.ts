// PATCH  /api/admin/tax/providers/:id — edit a provider.
// DELETE /api/admin/tax/providers/:id — remove it.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { providerPatchSchema } from "@/server/modules/tax/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const patch = providerPatchSchema.parse(await readJson(req));
  return json(await tax.updateProvider((await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  return json(await tax.deleteProvider((await params).id));
});
