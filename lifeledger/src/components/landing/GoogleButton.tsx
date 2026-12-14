// "Continue with Google" button for the login and sign-up forms. A plain <a>, not next/link: GET /api/auth/google
// is an API route that must load as a full page, and <Link> would prefetch it (starting a sign-in nobody asked for).
import { ctaClass } from "@/components/landing/Explained";
import { cx } from "@/components/ui/primitives";

export function GoogleButton({ label = "Continue with Google", hint, id }: { label?: string; hint: string; id: string }) {
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- an API route, see the note at the top */}
      <a href="/api/auth/google" aria-describedby={`${id}-hint`} className={cx(ctaClass, "w-full border border-line bg-white text-ink hover:bg-active")}>
        <GoogleMark />
        {label}
      </a>
      <p id={`${id}-hint`} className="mt-2.5 text-[13px] leading-5 text-secondary">{hint}</p>
    </div>
  );
}

/** "or" divider between the Google button and the email form. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-xs font-medium text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Google's standard "G" mark, as its sign-in branding guidelines ask for on this button. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
