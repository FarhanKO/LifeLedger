// GET  /api/insights/explain?kind=PAY_EXTRA — short template text for a suggestion kind (kept for older clients).
// POST /api/insights/explain — { subject: safe | thing | suggestion | forecast, key } → "Explain this" for one dashboard item:
//      rule-based history analysis, worded by Claude when CLAUDE_MODE=live (offline text otherwise). Educational.
import { z } from "zod";
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { explain } from "@/server/ai/explain";
import { requireUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

const explainSchema = z.object({ subject: z.enum(["safe", "thing", "suggestion", "forecast"]), key: z.string().min(1).max(120) });

export const GET = handle(async (req) => {
  await requireUser(req);
  return json(insights.explain(readQuery(req).kind ?? ""));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { subject, key } = explainSchema.parse(await readJson(req));
  return json(await explain(user.id, subject, key));
});
