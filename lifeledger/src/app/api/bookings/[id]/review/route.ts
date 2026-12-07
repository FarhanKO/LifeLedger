// POST /api/bookings/:id/review — rate a completed session 1–5; the counsellor's average updates.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { reviewSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { rating, review } = reviewSchema.parse(await readJson(req));
  return json(await consultations.review(user, (await params).id, rating, review), 201);
});
