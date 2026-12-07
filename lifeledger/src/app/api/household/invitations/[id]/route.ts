// POST /api/household/invitations/:id — { accept: true | false } answer an invitation.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { respondSchema } from "@/server/modules/household/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { accept } = respondSchema.parse(await readJson(req));
  return json(await household.respond(user.id, (await params).id, accept));
});
