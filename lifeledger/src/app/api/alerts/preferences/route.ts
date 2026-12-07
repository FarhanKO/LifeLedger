// PATCH /api/alerts/preferences — thresholds, channels (email, push), quiet hours, weekly digest, muted kinds.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import { preferencesSchema } from "@/server/modules/alerts/schemas";

export const PATCH = handle(async (req) => {
  const user = await requireUser(req);
  const patch = preferencesSchema.parse(await readJson(req));
  return json(await alerts.updatePreferences(user.id, patch));
});
