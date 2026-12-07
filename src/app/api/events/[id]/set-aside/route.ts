// POST /api/events/:id/set-aside — put money aside for the event (optionally taken from a wallet).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { setAsideSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const input = setAsideSchema.parse(await readJson(req));
  return json(await bills.setAside(user.id, (await params).id, input));
});
