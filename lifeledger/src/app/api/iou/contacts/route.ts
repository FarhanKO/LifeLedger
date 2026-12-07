// POST /api/iou/contacts — add a person or shop you lend to or borrow from.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { createContactSchema } from "@/server/modules/debt/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createContactSchema.parse(await readJson(req));
  return json(await debt.createContact(user.id, input), 201);
});
