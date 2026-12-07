// GET /api/shock/compare?ids=a,b,c — compare up to three saved scenarios side by side.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { compareQuerySchema } from "@/server/modules/shock/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { ids } = compareQuerySchema.parse(readQuery(req));
  return json(await shock.compare(user.id, ids));
});
