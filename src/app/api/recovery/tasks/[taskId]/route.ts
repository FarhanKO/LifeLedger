// PATCH /api/recovery/tasks/:taskId — tick (or untick) a weekly checklist task.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";
import { taskSchema } from "@/server/modules/shock/schemas";

type Ctx = { params: Promise<{ taskId: string }> };

export const PATCH = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { done } = taskSchema.parse(await readJson(req));
  return json(await shock.setTask(user.id, (await params).taskId, done));
});
