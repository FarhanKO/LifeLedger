// PATCH  /api/wallets/:id — rename a wallet or change its label / last digits.
// DELETE /api/wallets/:id — close an account: deleted if it has no history, otherwise hidden (it must be empty).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { updateWalletSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateWalletSchema.parse(await readJson(req));
  return json(await tracker.updateWallet(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await tracker.deleteWallet(user.id, (await params).id));
});
