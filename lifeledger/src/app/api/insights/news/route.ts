// GET /api/insights/news — the user's personalised "News & reads" (NewsData.io, ranked by backend rules).
import { handle, json } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return json({ items: await insights.newsFor(user.id) });
});
