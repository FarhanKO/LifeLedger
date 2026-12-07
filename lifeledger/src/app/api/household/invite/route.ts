// POST /api/household/invite — Owner invites { email, name, role: CONTRIBUTOR | VIEWER }.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { inviteSchema } from "@/server/modules/household/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = inviteSchema.parse(await readJson(req));
  return json(await household.invite(user.id, input), 201);
});
