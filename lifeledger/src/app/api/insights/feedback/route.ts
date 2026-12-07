// POST /api/insights/feedback — { key, response: ACCEPTED | DISMISSED | QUESTIONED }; changes future ranking.
import { z } from "zod";
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

const feedbackSchema = z.object({ key: z.string().min(3).max(120), response: z.enum(["ACCEPTED", "DISMISSED", "QUESTIONED"]) });

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { key, response } = feedbackSchema.parse(await readJson(req));
  return json(await insights.feedback(user.id, key, response), 201);
});
