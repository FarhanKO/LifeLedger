// POST /api/assistant/command/run — { action } save one proposal the user confirmed in the chat. The action is checked
// again (zod) and run by the module that owns it (tracker, goals, IOUs, bills, budget…), with that module's own checks.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { runSchema } from "@/server/engine/commands/schemas";
import * as commands from "@/server/engine/commands/service";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { action } = runSchema.parse(await readJson(req));
  return json(await commands.run(user.id, action), 201);
});
