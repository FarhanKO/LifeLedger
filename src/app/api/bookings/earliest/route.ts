// POST /api/bookings/earliest — Emergency Help: one tap books the earliest open slot of a fitting counsellor.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { earliestSchema } from "@/server/modules/counsellors/schemas";

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { type } = earliestSchema.parse(await readJson(req));
  return json(await counsellors.bookEarliest(user.id, type), 201);
});
