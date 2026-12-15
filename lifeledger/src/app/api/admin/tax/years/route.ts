// POST /api/admin/tax/years — add the next fiscal year as a copy of the newest year's rules (inactive until edited).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await tax.createNextTaxYear(), 201);
});
