// POST /api/assistant/command — { text } quick entry from the chat: proposals to confirm (offline rules first, then
// the AI may propose). Returns null when the message is a question for the assistant instead. Nothing is saved here.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { commandSchema } from "@/server/engine/commands/schemas";
import * as commands from "@/server/ai/commands";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { text } = commandSchema.parse(await readJson(req));
  return json({ result: await commands.propose(user.id, text) });
});
