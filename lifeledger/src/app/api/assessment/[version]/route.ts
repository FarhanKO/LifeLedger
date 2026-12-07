// PATCH /api/assessment/:version — save one step's answers; the life stage is re-evaluated.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";
import { saveStepSchema } from "@/server/modules/onboarding/schemas";

type Ctx = { params: Promise<{ version: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { step, answers } = saveStepSchema.parse(await readJson(req));
  return json(await onboarding.saveStep(user.id, Number((await params).version), step, answers));
});
