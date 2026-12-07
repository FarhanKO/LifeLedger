// PATCH /api/share-grants/:id — change what the counsellor may see, extend by N days, or revoke.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { shareSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await consultations.updateShare(user.id, (await params).id, shareSchema.parse(await readJson(req))));
});
