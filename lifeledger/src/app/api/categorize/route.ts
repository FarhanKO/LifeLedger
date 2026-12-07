// GET /api/categorize?description=Pathao — which category and bucket an entry would get automatically.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { suggestQuerySchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { description } = suggestQuerySchema.parse(readQuery(req));
  return json(await tracker.suggest(user.id, description));
});
