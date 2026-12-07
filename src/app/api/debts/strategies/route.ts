// GET /api/debts/strategies?extra=2000 — Avalanche vs Snowball vs Custom, and what an extra monthly amount saves.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { strategyQuerySchema } from "@/server/modules/debt/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { extra } = strategyQuerySchema.parse(readQuery(req));
  return json(await debt.strategies(user.id, extra));
});
