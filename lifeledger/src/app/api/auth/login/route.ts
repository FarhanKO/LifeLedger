// POST /api/auth/login — email + password → signed token (also set as the browser session cookie).
import { handle, json, readJson } from "@/server/core/http";
import { sessionCookie } from "@/server/core/token";
import * as accounts from "@/server/modules/accounts/service";
import { loginSchema } from "@/server/modules/accounts/schemas";

export const POST = handle(async (req) => {
  const session = await accounts.login(loginSchema.parse(await readJson(req)));
  const res = json(session);
  res.headers.set("Set-Cookie", sessionCookie(session.token));
  return res;
});
