// POST /api/settings/password — change the password (or set a first one on a Google-only account).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { passwordSchema } from "@/server/modules/settings/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await settings.changePassword(user.id, passwordSchema.parse(await readJson(req))));
});
