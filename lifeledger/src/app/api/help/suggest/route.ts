// GET /api/help/suggest?q=charged twice for a session — up to 3 articles that may already answer a support request.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { suggestQuerySchema } from "@/server/modules/support/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await support.suggest(user.role, suggestQuerySchema.parse(readQuery(req)).q));
});
