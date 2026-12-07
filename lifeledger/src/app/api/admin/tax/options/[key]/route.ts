// PATCH /api/admin/tax/options/:key — update an option's return range, yearly cap or lock-in.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { optionPatchSchema } from "@/server/modules/tax/schemas";

type Ctx = { params: Promise<{ key: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const patch = optionPatchSchema.parse(await readJson(req));
  return json(await tax.updateOption((await params).key, patch));
});
