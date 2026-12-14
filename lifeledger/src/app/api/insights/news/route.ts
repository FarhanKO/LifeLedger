// /api/insights/news — the user's personalised "News & reads" (NewsData.io, ranked by backend rules).
// GET: the saved articles + when they were fetched. POST: fetch fresh news now (at most once every 30 minutes).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const [items, status] = await Promise.all([insights.newsFor(user.id, 8), insights.newsStatus()]);
  return json({ items, ...status });
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const result = await insights.refreshNewsNow(); // 429 while the cooldown runs
  const [items, status] = await Promise.all([insights.newsFor(user.id, 8), insights.newsStatus()]);
  return json({ ...result, items, ...status });
});
