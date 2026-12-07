// PATCH /api/admin/life-events/:type — edit an event template's components or monthly cost.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";
import { templatePatchSchema } from "@/server/modules/lifeevents/schemas";

type Ctx = { params: Promise<{ type: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const patch = templatePatchSchema.parse(await readJson(req));
  return json(await lifeevents.updateTemplate((await params).type, patch));
});
