// GET  /api/resilience/snapshots — monthly score history (the trend bars).
// POST /api/resilience/snapshots — store this month's score (run monthly by the scheduler).
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import { snapshotSchema } from "@/server/modules/emergency/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json(await emergency.history(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { month } = snapshotSchema.parse(await readJson(req));
  return json(await emergency.saveSnapshot(user.id, month), 201);
});
