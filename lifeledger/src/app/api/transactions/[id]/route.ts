// GET    /api/transactions/:id — one transaction.
// PATCH  /api/transactions/:id — edit it; a new category also teaches the categoriser.
// DELETE /api/transactions/:id — delete it and give the money back to the wallet.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateTransactionSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tracker.getTransaction(user.id, (await params).id));
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateTransactionSchema.parse(await readJson(req));
  return json(await tracker.updateTransaction(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tracker.deleteTransaction(user.id, (await params).id));
});
