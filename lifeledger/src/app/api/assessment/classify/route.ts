// POST /api/assessment/classify — preview the life stage and snapshot for a set of answers (nothing saved).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";
import { answersSchema } from "@/server/modules/onboarding/schemas";

export const POST = handle(async (req) => {
  await requireUser(req);
  return json(onboarding.preview(answersSchema.parse(await readJson(req))));
});
