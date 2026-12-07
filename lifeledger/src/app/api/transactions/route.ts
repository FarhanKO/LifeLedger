// GET  /api/transactions — search and filter by text, date range, type, category, bucket, wallet.
// POST /api/transactions — record income or an expense; auto-categorised, and the wallet balance updates.
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { createTransactionSchema, listTransactionsSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";
import "@/server/container"; // real-time risk check on new transactions

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const query = listTransactionsSchema.parse(readQuery(req));
  return json(await tracker.listTransactions(user.id, query));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createTransactionSchema.parse(await readJson(req));
  return json(await tracker.recordTransaction(user.id, input), 201);
});
