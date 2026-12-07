// GET  /api/bookings — my bookings (a counsellor sees the requests made to them).
// POST /api/bookings — book an open slot; it can't be double-booked.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import * as consultations from "@/server/modules/consultations/service";
import { bookSchema } from "@/server/modules/counsellors/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await consultations.list(user));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  return json(await counsellors.book(user.id, bookSchema.parse(await readJson(req))), 201);
});
