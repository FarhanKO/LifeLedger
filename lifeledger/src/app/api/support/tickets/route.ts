// GET  /api/support/tickets — my support requests.
// POST /api/support/tickets { category, subject, message } — open a request (priority and reply time are set by rules).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { ticketSchema } from "@/server/modules/support/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await support.myTickets(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR"]);
  return json(await support.openTicket(user, ticketSchema.parse(await readJson(req))), 201);
});
