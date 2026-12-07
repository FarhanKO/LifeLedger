// GET /api/admin/tax — tax years, investment options and providers (admin reference data).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await tax.adminData());
});
