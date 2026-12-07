// POST /api/household/goals/:id/contribute — { amount, walletId } put money into a shared goal.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import { sharedContributionSchema } from "@/server/modules/household/schemas";
import "@/server/container"; // real-time risk check on new transactions

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = sharedContributionSchema.parse(await readJson(req));
  return json(await household.contributeShared(user.id, (await params).id, input), 201);
});
