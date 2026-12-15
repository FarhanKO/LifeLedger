// PATCH /api/settings/profile — name and phone. Re-issues the session cookie because the token carries the name.
import { handle, json, readJson } from "@/server/core/http";
import { sessionCookie } from "@/server/core/token";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { profileSchema } from "@/server/modules/settings/schemas";

export const PATCH = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]); // every role has Settings
  const result = await settings.updateProfile(user.id, profileSchema.parse(await readJson(req)));
  const res = json(result);
  res.headers.set("Set-Cookie", sessionCookie(result.token));
  return res;
});
