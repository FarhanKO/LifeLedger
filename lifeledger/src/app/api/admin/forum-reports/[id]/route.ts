// PATCH /api/admin/forum-reports/:id — HIDE the post or DISMISS the report.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as forum from "@/server/modules/forum/service";
import { resolveReportSchema } from "@/server/modules/forum/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  await requireUser(req, ["ADMIN"]);
  const { action } = resolveReportSchema.parse(await readJson(req));
  return json(await forum.resolveReport((await params).id, action));
});
