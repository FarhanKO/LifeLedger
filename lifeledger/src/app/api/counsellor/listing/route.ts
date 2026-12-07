// GET   /api/counsellor/listing — the logged-in counsellor's own service listing, availability and leave.
// PATCH /api/counsellor/listing — edit about, specialisations, languages, fee or session length.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { listingSchema } from "@/server/modules/counsellors/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await counsellors.myListing(user.id));
});

export const PATCH = handle(async (req) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await counsellors.updateListing(user.id, listingSchema.parse(await readJson(req))));
});
