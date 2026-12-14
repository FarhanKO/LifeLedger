// DELETE /api/settings/account — body { confirm: "DELETE", password? }. Deletes the account and logs the browser out.
import { handle, json, readJson } from "@/server/core/http";
import { CLEAR_SESSION_COOKIE } from "@/server/core/token";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { deleteAccountSchema } from "@/server/modules/settings/schemas";

export const DELETE = handle(async (req) => {
  const user = await requireUser(req);
  const result = await settings.deleteAccount(user.id, deleteAccountSchema.parse(await readJson(req)));
  const res = json(result);
  res.headers.set("Set-Cookie", CLEAR_SESSION_COOKIE);
  return res;
});
