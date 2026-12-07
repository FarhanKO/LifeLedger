// POST /api/emergency-fund/auto-transfer — a monthly transfer into the fund (a tracker recurring rule).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import { autoTransferSchema } from "@/server/modules/emergency/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.autoTransfer(user.id, autoTransferSchema.parse(await readJson(req))), 201);
});
