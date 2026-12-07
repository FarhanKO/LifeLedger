// PATCH  /api/tasks/:id — the user updates progress on an action-plan task.
// DELETE /api/tasks/:id — the counsellor removes a task from the plan.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { updateTaskSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await consultations.updateTask(user, (await params).id, updateTaskSchema.parse(await readJson(req))));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await consultations.deleteTask(user, (await params).id));
});
