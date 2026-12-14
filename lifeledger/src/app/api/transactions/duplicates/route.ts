// GET  /api/transactions/duplicates — entries that look like the same payment recorded twice, with % sure and why.
// POST /api/transactions/duplicates — answer one pair: keep both, delete one, or merge them into one.
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { duplicatesQuerySchema, resolveDuplicateSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";
import "@/server/container";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.findDuplicates(user.id, duplicatesQuerySchema.parse(readQuery(req))));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.resolveDuplicate(user.id, resolveDuplicateSchema.parse(await readJson(req))));
});
