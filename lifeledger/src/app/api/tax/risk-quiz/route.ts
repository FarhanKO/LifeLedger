// POST /api/tax/risk-quiz — five answers (1–3) → Conservative, Balanced or Growth.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as tax from "@/server/modules/tax/service";
import { riskQuizSchema } from "@/server/modules/tax/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { answers } = riskQuizSchema.parse(await readJson(req));
  return json(await tax.saveRiskQuiz(user.id, answers));
});
