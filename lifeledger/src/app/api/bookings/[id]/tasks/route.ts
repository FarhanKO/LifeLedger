// POST /api/bookings/:id/tasks — the counsellor adds a task to the action plan.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { createTaskSchema } from "@/server/modules/consultations/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req, ["COUNSELLOR"]);
  return json(await consultations.addTask(user, (await params).id, createTaskSchema.parse(await readJson(req))), 201);
});
