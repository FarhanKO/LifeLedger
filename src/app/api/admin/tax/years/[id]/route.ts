// PATCH /api/admin/tax/years/:id — update slabs, limits, rebate rules or inflation; { active: true } makes it the current year.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { taxYearPatchSchema } from "@/server/modules/tax/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const patch = taxYearPatchSchema.parse(await readJson(req));
  return json(await tax.updateTaxYear((await params).id, patch));
});
