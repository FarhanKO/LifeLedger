// GET /api/tracker/summary?month=2026-11 — income, spent, surplus and the five money buckets.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { monthQuerySchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { month } = monthQuerySchema.parse(readQuery(req));
  return json(await tracker.monthSummary(user.id, month));
});
