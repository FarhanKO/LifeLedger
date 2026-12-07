// POST /api/bookings/:id/share — before the session, the user picks what the counsellor may see
// ({ "sections": ["cashflow","budget","debts","emergencyFund","simulations"], "days": 7 }).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { createShareSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = createShareSchema.parse(await readJson(req));
  return json(await consultations.shareWithCounsellor(user.id, (await params).id, input), 201);
});
