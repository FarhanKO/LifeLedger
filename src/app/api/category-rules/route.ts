// GET /api/category-rules — rules the categoriser has learned from the user's corrections.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.listRules(user.id));
});
