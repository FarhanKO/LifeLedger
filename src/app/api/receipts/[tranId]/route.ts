// GET /api/receipts/:tranId — payment receipt (the user who paid or the session's counsellor).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

type Ctx = { params: Promise<{ tranId: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await consultations.receipt(user, (await params).tranId));
});
