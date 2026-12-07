// GET  /api/wallets — the user's wallets with live balances and the spendable total.
// POST /api/wallets — add a wallet (cash, bank account or mobile wallet).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { createWalletSchema } from "@/server/modules/tracker/schemas";
import * as tracker from "@/server/modules/tracker/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await tracker.listWallets(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createWalletSchema.parse(await readJson(req));
  return json(await tracker.createWallet(user.id, input), 201);
});
