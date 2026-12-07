// POST /api/ml/train — admin only. { rebuildDataset?: boolean } → regenerate the 1,200 households first (optional),
// then retrain all three models and return their test results.
import { z } from "zod";
import { handle, json, readJson } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as ml from "@/server/modules/ml/service";

const trainSchema = z.object({ rebuildDataset: z.boolean().optional() });

export const POST = handle(async (req) => {
  await requireUser(req, ["ADMIN"]);
  const { rebuildDataset } = trainSchema.parse(await readJson(req).catch(() => ({}))); // an empty body = just retrain
  const dataset = rebuildDataset ? await ml.rebuildDataset() : null;
  return json({ dataset, ...(await ml.train()) });
});
