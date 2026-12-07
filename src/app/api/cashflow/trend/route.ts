// GET /api/cashflow/trend?months=6 — month-by-month income, spending, saving and surplus.
import { z } from "zod";
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";

const querySchema = z.object({ months: z.coerce.number().int().min(2).max(12).default(6) });

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { months } = querySchema.parse(readQuery(req));
  return json(await cashflow.trend(user.id, months));
});
