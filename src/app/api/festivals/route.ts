// GET  /api/festivals — Festival Shield: countdown, vault split and the post-festival guardrail.
// POST /api/festivals — plan a festival (Eid, Puja, Pohela Boishakh…).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { createFestivalSchema } from "@/server/modules/budget/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await budget.listFestivals(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await budget.createFestival(user.id, createFestivalSchema.parse(await readJson(req))), 201);
});
