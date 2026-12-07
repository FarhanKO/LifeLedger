// POST /api/festivals/:id/bonus — a festival bonus is recorded as income and ring-fenced in the vault.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { bonusSchema } from "@/server/modules/budget/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = bonusSchema.parse(await readJson(req));
  return json(await budget.addBonus(user.id, (await params).id, input), 201);
});
