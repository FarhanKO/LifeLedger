// GET /api/counsellors/:id?from=2026-11-09 — profile, credentials, reviews and 7 days of slots (booked = Unavailable).
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { profileQuerySchema } from "@/server/modules/counsellors/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  await requireUser(req);
  const { from } = profileQuerySchema.parse(readQuery(req));
  return json(await counsellors.profile((await params).id, from));
});
