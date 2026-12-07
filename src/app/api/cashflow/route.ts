// GET /api/cashflow?month=2026-11&period=month|quarter|half — income vs spending, money flow and top categories.
import { z } from "zod";
import { handle, json, readQuery } from "@/server/core/http";
import { monthString } from "@/server/core/validation";
import { requireUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";

const querySchema = z.object({ month: monthString.optional(), period: z.enum(["month", "quarter", "half"]).default("month") });

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const q = querySchema.parse(readQuery(req));
  return json(await cashflow.analysis(user.id, q.month, q.period));
});
