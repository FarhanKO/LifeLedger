// POST /api/festivals/:id/top-up — move regular money into the vault; refused by the hangover guardrail
// if it would eat into next month's rent, utilities and groceries.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { topUpSchema } from "@/server/modules/budget/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = topUpSchema.parse(await readJson(req));
  return json(await budget.topUp(user.id, (await params).id, input), 201);
});
