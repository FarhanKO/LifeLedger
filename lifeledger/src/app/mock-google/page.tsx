// Offline twin of Google's sign-in screen (SSO_MODE mock — local runs and CI, never production).
// Type any email and name; "Continue" posts to /api/auth/google/mock, which redirects to our callback
// with a one-time code, exactly like Google does after its consent screen.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ssoMode } from "@/server/infra/sso";

export const metadata: Metadata = { title: "Google sign-in (test page) · LifeLedger" };

// Same look as the app's inputClass, written out because that constant lives in a client-only file ("use client")
// and a server page like this one cannot read its value.
const input = "h-12 w-full rounded-[14px] border border-line bg-white px-3.5 text-sm text-primary outline-none focus:border-blue focus:ring-2 focus:ring-blue-bg";

export default async function MockGooglePage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (ssoMode() !== "mock") notFound();
  const { state } = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center bg-card px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[32px] bg-white p-6 shadow-sm sm:p-8">
        <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-secondary">
          <span>Google sign-in · test page</span><span className="rounded-full bg-amber-bg px-2 py-0.5 text-amber">Mock</span>
        </p>
        {!state ? (
          <p className="mt-6 text-sm text-red">This page must be opened from “Continue with Google”. <Link href="/login" className="font-semibold text-blue">Back to log in</Link></p>
        ) : (
          <form method="post" action="/api/auth/google/mock" className="mt-6 space-y-4">
            <input type="hidden" name="state" value={state} />
            <div>
              <h1 className="text-xl font-bold">Choose the Google account</h1>
              <p className="mt-1 text-[13px] leading-5 text-nav">
                Use the email of an existing LifeLedger account to link Google to it, or a new email to create a new account.
              </p>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-secondary">Email</span>
              <input name="email" type="email" required autoFocus className={input} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-secondary">Name (for a new account)</span>
              <input name="name" maxLength={60} className={input} />
            </label>
            <button className="h-12 w-full rounded-[14px] bg-ink text-[15px] font-semibold text-white">Continue</button>
            {/* A plain <a>: <Link> would prefetch this API route and cancel the sign-in on its own. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/auth/google/callback?error=access_denied" className="block h-11 w-full rounded-[14px] border border-line bg-white text-center text-sm font-semibold leading-[44px] text-nav">
              Cancel
            </a>
            <p className="text-[11px] leading-4 text-secondary">
              No Google account is contacted. This page stands in for Google when SSO_MODE is not “google”, and is switched off in production.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
