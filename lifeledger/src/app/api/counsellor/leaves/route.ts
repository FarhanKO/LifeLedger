// POST /api/counsellor/leaves — mark a leave day { day: "2026-11-13" }; that day's open slots disappear.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { leaveSchema } from "@/server/modules/counsellors/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await counsellors.addLeave(user.id, leaveSchema.parse(await readJson(req)).day), 201);
});
