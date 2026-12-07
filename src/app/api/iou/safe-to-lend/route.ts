// GET /api/iou/safe-to-lend?contactId= — how much the user can lend right now without touching bills, essentials or savings.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { contactId } = readQuery(req);
  return json(await debt.safeToLend(user.id, contactId || undefined));
});
