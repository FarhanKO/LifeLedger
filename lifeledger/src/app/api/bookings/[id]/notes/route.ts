// PATCH /api/bookings/:id/notes — the counsellor's private notes (never shown to the user).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { notesSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  const { privateNotes } = notesSchema.parse(await readJson(req));
  return json(await consultations.saveNotes(user, (await params).id, privateNotes));
});
