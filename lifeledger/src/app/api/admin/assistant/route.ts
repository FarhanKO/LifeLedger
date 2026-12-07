// GET   /api/admin/assistant — the assistant's daily question limit and AI mode.
// PATCH /api/admin/assistant — { dailyLimit: 1–200 }.
import { z } from "zod";
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as assistant from "@/server/ai/assistant";

const limitSchema = z.object({ dailyLimit: z.number().int().min(1).max(200) });

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await assistant.settings());
});

export const PATCH = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  const { dailyLimit } = limitSchema.parse(await readJson(req));
  return json(await assistant.setDailyLimit(dailyLimit));
});
