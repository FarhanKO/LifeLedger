// POST /api/assessment/:version/submit — finalise the version; the user's life stage is updated everywhere.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";

type Ctx = { params: Promise<{ version: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await onboarding.submit(user.id, Number((await params).version)));
});
