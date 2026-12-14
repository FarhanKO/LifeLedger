// GET   /api/support/tickets/:id — the request with every message (its owner or an admin).
// PATCH /api/support/tickets/:id { action: "close" | "reopen" }
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";
import { statusSchema } from "@/server/modules/support/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  return json(await support.ticket(user, (await params).id));
});

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const user = await requireUser(req, ["USER", "COUNSELLOR", "ADMIN"]);
  const { action } = statusSchema.parse(await readJson(req));
  return json(await support.setStatus(user, (await params).id, action));
});
