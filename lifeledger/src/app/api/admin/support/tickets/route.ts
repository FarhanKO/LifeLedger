// GET /api/admin/support/tickets?status=OPEN — the support queue: HIGH priority first, then the earliest promised reply.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { adminTicketQuerySchema } from "@/server/modules/support/schemas";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json(await support.queue(adminTicketQuerySchema.parse(readQuery(req)).status));
});
