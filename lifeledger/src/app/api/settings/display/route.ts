// PATCH /api/settings/display — language, text size, reduced motion and the start page after log-in.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { displaySchema } from "@/server/modules/settings/schemas";

export const PATCH = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]); // every role has Settings
  return json(await settings.saveDisplay(user.id, displaySchema.parse(await readJson(req))));
});
