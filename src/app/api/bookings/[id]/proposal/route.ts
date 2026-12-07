// PATCH /api/bookings/:id/proposal — the user accepts or declines the new time the counsellor proposed.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { proposalSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { accept } = proposalSchema.parse(await readJson(req));
  return json(await consultations.answerProposal(user, (await params).id, accept));
});
