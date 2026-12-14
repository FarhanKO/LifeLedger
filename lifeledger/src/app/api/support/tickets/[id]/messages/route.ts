// POST /api/support/tickets/:id/messages { body } — reply. The owner hands it back to support;
// an admin's reply waits for the owner and emails them.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { messageSchema } from "@/server/modules/support/schemas";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  const { body } = messageSchema.parse(await readJson(req));
  return json(await support.reply(user, (await params).id, body), 201);
});
