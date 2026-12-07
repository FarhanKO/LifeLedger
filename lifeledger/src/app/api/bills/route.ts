// GET  /api/bills — every recurring bill with its next unpaid due date.
// POST /api/bills — add a bill; if Google Calendar is connected it becomes a recurring event with reminders.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import { createBillSchema } from "@/server/modules/bills/schemas";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await bills.listBills(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const input = createBillSchema.parse(await readJson(req));
  return json(await bills.createBill(user.id, input), 201);
});
