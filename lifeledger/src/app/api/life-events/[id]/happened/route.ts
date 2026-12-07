// POST /api/life-events/:id/happened — the event happened: update the assessment and re-plan everything.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";
import { happenedSchema } from "@/server/modules/lifeevents/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { happenedOn } = happenedSchema.parse(await readJson(req));
  return json(await lifeevents.happened(user.id, (await params).id, happenedOn));
});
