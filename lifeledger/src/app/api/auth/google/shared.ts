// Small helpers shared by the Google sign-in routes.

/** Cookie that remembers the random `state` sent to Google, for 10 minutes. */
export const STATE_COOKIE = "ll_oauth_state";

/**
 * A redirect that can also set cookies (Response.redirect's headers cannot be changed).
 * Paths of our own stay relative ("/login"), so the browser stays on the host it is using
 * (localhost or 127.0.0.1) and keeps its cookies; Google's address is absolute.
 */
export function redirect(to: string, cookies: string[] = [], status = 302): Response {
  const headers = new Headers({ Location: to });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(null, { status, headers });
}

/** Reads one cookie from the request. */
export function readCookie(req: Request, name: string): string | null {
  const match = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}
