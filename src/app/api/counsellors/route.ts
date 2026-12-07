// GET /api/counsellors — search verified counsellors by specialisation, language, fee and rating (Smart Match first).
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { searchSchema } from "@/server/modules/counsellors/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await counsellors.search(user.id, searchSchema.parse(readQuery(req))));
});
