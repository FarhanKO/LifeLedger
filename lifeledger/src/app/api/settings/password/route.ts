// POST /api/settings/password — change the password (or set a first one on a Google-only account).
// Every other login ends (sessionVersion + 1); this browser gets a fresh session cookie so it stays logged in.
// Every role can change its own password.
import { handle, json, readJson } from "@/server/core/http";
import { sessionCookie } from "@/server/core/token";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { passwordSchema } from "@/server/modules/settings/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  const result = await settings.changePassword(user.id, passwordSchema.parse(await readJson(req)));
  const res = json(result);
  res.headers.set("Set-Cookie", sessionCookie(result.token));
  return res;
});
