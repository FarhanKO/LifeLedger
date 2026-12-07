// POST /api/transactions/import — CSV statement import with column mapping and duplicate detection.
// Send "dryRun": true first to preview what would be imported.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { importCsvSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";
import "@/server/container"; // real-time risk check on new transactions

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = importCsvSchema.parse(await readJson(req));
  const result = await tracker.importCsv(user.id, input);
  return json(result, result.dryRun ? 200 : 201);
});
