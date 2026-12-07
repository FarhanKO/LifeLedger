// GET /api/emergency-fund/runway — cash runway if income stops, falls 50% or continues.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.runway(user.id));
});
