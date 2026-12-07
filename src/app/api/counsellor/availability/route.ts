// POST /api/counsellor/availability — add a weekly slot, e.g. { weekday: 2, time: "19:00" } = every Tuesday 7 PM.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { availabilitySchema } from "@/server/modules/counsellors/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await counsellors.addAvailability(user.id, availabilitySchema.parse(await readJson(req))), 201);
});
