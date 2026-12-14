// GET /api/calendar/callback — Google sends the user back here after the consent screen (google mode only).
import { ApiError, handle } from "@/server/core/http";
import * as bills from "@/server/modules/bills/service";

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) throw new ApiError(400, url.searchParams.get("error") ?? "Missing code or state");
  const { role } = await bills.finishGoogleConnect(code, state);
  const back = role === "COUNSELLOR" ? "/counsellor?calendar=connected" : role === "ADMIN" ? "/admin?calendar=connected" : "/bills?calendar=connected";
  return Response.redirect(new URL(back, req.url), 302);
});
