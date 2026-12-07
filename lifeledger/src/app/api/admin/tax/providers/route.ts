// POST /api/admin/tax/providers — add a provider to Where to Invest.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { providerSchema } from "@/server/modules/tax/schemas";

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  const input = providerSchema.parse(await readJson(req));
  return json(await tax.createProvider(input), 201);
});
