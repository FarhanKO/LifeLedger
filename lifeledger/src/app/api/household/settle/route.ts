// POST /api/household/settle — { toMemberId, amount, walletId } pay a housemate back.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { settleSchema } from "@/server/modules/household/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = settleSchema.parse(await readJson(req));
  return json(await household.settle(user.id, input), 201);
});
