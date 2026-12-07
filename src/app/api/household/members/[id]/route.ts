// PATCH  /api/household/members/:id — Owner changes a member's role.
// DELETE /api/household/members/:id — remove a member (Owner) or leave (yourself); balances must be settled.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { roleSchema } from "@/server/modules/household/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { role } = roleSchema.parse(await readJson(req));
  return json(await household.setRole(user.id, (await params).id, role));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await household.removeMember(user.id, (await params).id));
});
