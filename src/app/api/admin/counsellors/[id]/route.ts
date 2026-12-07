// PATCH /api/admin/counsellors/:id — approve (listed + bookable) or reject with a reason.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { reviewApplicationSchema } from "@/server/modules/counsellors/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const { action, reason } = reviewApplicationSchema.parse(await readJson(req));
  return json(await counsellors.reviewApplication((await params).id, action, reason));
});
