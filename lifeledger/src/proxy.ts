// Runs before every request (Next.js 16 "proxy", formerly middleware).
// 1. Pages: visitors without a valid session may open the homepage ("/"), /login, /signup and /mock-google; any other page
//    sends them to /login. Logged-in people skip those and go to their own home, and each role is kept on
//    its own pages (users: the money app · counsellors: /counsellor · admins: /admin; the community is shared).
// 2. /api: allow Postman (web.postman.co) to call the API from the browser (CORS + preflight).
import { NextResponse, type NextRequest } from "next/server";
import { homeFor } from "@/server/core/home";
import { SESSION_COOKIE, verifyToken } from "@/server/core/token";

const PUBLIC_PAGES = ["/", "/login", "/signup", "/mock-google"]; // /mock-google: the offline Google sign-in page

/** Which role may open this page (null = any logged-in role). */
function pageRole(pathname: string): string | null {
  if (/^\/admin(\/|$)/.test(pathname)) return "ADMIN";
  if (/^\/counsellor(\/|$)/.test(pathname)) return "COUNSELLOR"; // not /counsellors (the user directory)
  if (/^\/community(\/|$)/.test(pathname)) return null;
  if (/^\/(help|support)(\/|$)/.test(pathname)) return null; // Help & support: every role (admins answer requests)
  if (/^\/settings(\/|$)/.test(pathname)) return null; // Settings: every role (profile, password, display)
  if (/^\/receipts(\/|$)/.test(pathname)) return null; // the payer or the session's counsellor (checked by the service)
  return "USER";
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && /^https:\/\/([a-z0-9-]+\.)*postman\.(co|com)$/.test(origin) ? origin : null;
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Private-Network": "true", // lets an https page reach localhost
    Vary: "Origin",
  };
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/")) {
    const headers = corsHeaders(req.headers.get("origin"));
    if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
    const res = NextResponse.next();
    Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }

  const session = await verifyToken(req.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC_PAGES.includes(pathname);
  if (!session) return isPublic ? NextResponse.next() : NextResponse.redirect(new URL("/login", req.url));
  if (isPublic) return NextResponse.redirect(new URL(homeFor(session.role), req.url));
  const role = pageRole(pathname);
  if (role && role !== session.role) return NextResponse.redirect(new URL(homeFor(session.role), req.url));
  return NextResponse.next();
}

export const config = {
  // Skip Next.js internals and static files (sw.js, the push service worker, is public).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|js)$).*)"],
};
