// GET    /api/assistant/:id — one conversation.
// DELETE /api/assistant/:id — delete it.
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as assistant from "@/server/ai/assistant";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await assistant.thread(user.id, (await params).id));
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  return json(await assistant.deleteThread(user.id, (await params).id));
});
