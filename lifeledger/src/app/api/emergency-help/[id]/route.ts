// PATCH  /api/emergency-help/:id — admin edits a directory entry.
// DELETE /api/emergency-help/:id — admin removes it.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { updateContactSchema } from "@/server/modules/counsellors/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  return json(await counsellors.updateContact((await params).id, updateContactSchema.parse(await readJson(req))));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  return json(await counsellors.deleteContact((await params).id));
});
