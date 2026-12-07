// GET /api/iou/loans/:id/reminder?lang=bn&tone=FRIENDLY — polite reminder text + WhatsApp and SMS links.
import { handle, json, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as debt from "@/server/modules/debt/service";
import { reminderQuerySchema } from "@/server/modules/debt/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const user = await requireUser(req);
  const { lang, tone } = reminderQuerySchema.parse(readQuery(req));
  return json(await debt.reminder(user.id, (await params).id, lang, tone));
});
