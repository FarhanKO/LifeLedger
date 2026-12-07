// PATCH  /api/festivals/:id — rename, move the date or change the cost split.
// DELETE /api/festivals/:id — remove the festival (the tracker entries stay).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as budget from "@/server/modules/budget/service";
import { updateFestivalSchema } from "@/server/modules/budget/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const patch = updateFestivalSchema.parse(await readJson(req));
  return json(await budget.updateFestival(user.id, (await params).id, patch));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await budget.deleteFestival(user.id, (await params).id));
});
