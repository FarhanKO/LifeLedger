// GET  /api/emergency-help?type=DEBT — where to go in an emergency (999, legal aid 16430, your lender…);
//      the bank letter is pre-filled with the user's own loans.
// POST /api/emergency-help — admin adds a directory entry.
import { handle, json, readJson, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { contactSchema, helpQuerySchema } from "@/server/modules/counsellors/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  const { type } = helpQuerySchema.parse(readQuery(req));
  return json(await counsellors.emergencyHelp(user.role === "USER" ? user : null, type));
});

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await counsellors.createContact(contactSchema.parse(await readJson(req))), 201);
});
