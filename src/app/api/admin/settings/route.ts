// GET   /api/admin/settings — platform settings (the consultation commission).
// PATCH /api/admin/settings — { "commissionPct": 0–50 }; applies to payments made from now on.
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import { commissionSchema } from "@/server/modules/consultations/schemas";

export const GET = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  return json({ commissionPct: await consultations.commissionPct() });
});

export const PATCH = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  const { commissionPct } = commissionSchema.parse(await readJson(req));
  return json(await consultations.setCommission(commissionPct));
});
