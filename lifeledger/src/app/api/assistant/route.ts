// GET  /api/assistant — conversations, starter questions and today's usage.
// POST /api/assistant — { question, threadId? } ask the AI Money Assistant (guardrails first; Gemini or the offline twin).
import { z } from "zod";
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as assistant from "@/server/ai/assistant";

const askSchema = z.object({ question: z.string().trim().min(2).max(500), threadId: z.string().optional() });

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await assistant.threads(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { question, threadId } = askSchema.parse(await readJson(req));
  return json(await assistant.ask(user.id, question, threadId), 201);
});
