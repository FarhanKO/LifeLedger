// GET /api/share-grants/:id/summary — the counsellor's read-only view of only the shared sections.
// Refused once the grant expires or is revoked; every successful view is logged.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { sharedSummary } from "@/server/engine/policy/share";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await sharedSummary(user, (await params).id));
});
