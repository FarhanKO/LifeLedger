// GET  /api/budgets/:month/trade-off?lineId=…&cut=1500 — how a monthly cut speeds up the emergency fund.
// POST /api/budgets/:month/trade-off — accept it: the cut moves from that line into the emergency-fund line.
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { applyTradeOffSchema, tradeOffQuerySchema } from "@/server/modules/budget/schemas";
import { monthString } from "@/server/core/validation";

type Ctx = { params: Promise<{ month: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { lineId, cut } = tradeOffQuerySchema.parse(readQuery(req));
  return json(await budget.tradeOff(user.id, monthString.parse((await params).month), lineId, cut));
});

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { lineId, cut } = applyTradeOffSchema.parse(await readJson(req));
  return json(await budget.applyTradeOff(user.id, monthString.parse((await params).month), lineId, cut));
});
