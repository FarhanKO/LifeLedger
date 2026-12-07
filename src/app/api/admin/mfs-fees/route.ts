// GET  /api/admin/mfs-fees — the MFS cash-out fee table.
// POST /api/admin/mfs-fees — add a fee tier.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { mfsFeeSchema } from "@/server/modules/household/schemas";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await household.listFees());
});

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  const input = mfsFeeSchema.parse(await readJson(req));
  return json(await household.createFee(input), 201);
});
