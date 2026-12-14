// GET /api/settings — profile, sign-in methods and display & language preferences for the Settings page.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await settings.overview(user.id));
});
