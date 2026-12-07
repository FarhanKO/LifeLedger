// GET /api/admin/forum-reports — reported forum posts waiting for review (open first).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await forum.reports());
});
