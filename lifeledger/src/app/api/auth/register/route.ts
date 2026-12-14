// POST /api/auth/register — create an account (user or counsellor) and log in.
// A counsellor also sends their application; it stays PENDING until an admin checks the credentials.
import { handle, json, readJson } from "@/server/core/http";
import { sessionCookie } from "@/server/core/token";
import * as accounts from "@/server/modules/accounts/service";
import { registerSchema } from "@/server/modules/accounts/schemas";

export const POST = handle(async (req) => {
  const session = await accounts.register(registerSchema.parse(await readJson(req)));
  const res = json(session, 201);
  res.headers.set("Set-Cookie", sessionCookie(session.token));
  return res;
});
