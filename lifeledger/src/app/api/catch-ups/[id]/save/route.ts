// POST /api/catch-ups/:id/save — record this month's catch-up saving (a tracker entry into the emergency fund).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { catchUpSaveSchema } from "@/server/modules/budget/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = catchUpSaveSchema.parse(await readJson(req));
  return json(await budget.saveCatchUp(user.id, (await params).id, input), 201);
});
