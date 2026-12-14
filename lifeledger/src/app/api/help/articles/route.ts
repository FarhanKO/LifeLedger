// GET /api/help/articles?q=bkash&topic=Tracking money — the Help Center: topics and articles, or search results.
// Users and counsellors each see their own guides plus the shared ones; admins see all.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { helpQuerySchema } from "@/server/modules/support/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  return json(await support.helpCenter(user.role, helpQuerySchema.parse(readQuery(req))));
});
