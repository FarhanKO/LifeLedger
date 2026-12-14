"use client";
// Log in / sign up pop-up over the homepage. It opens when the address has ?auth=login or ?auth=signup
// (every "Log in" and "Create free account" button adds that), so the page behind stays where it was.
// /login and /signup redirect here too. ?role=counsellor opens sign-up with "I am a counsellor" chosen;
// ?error=<code> shows why a Google sign-in failed.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/shell/Sidebar";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { AUTH } from "./Explained";
import { LoginForm } from "./LoginForm";
import { SignupForm } from "./SignupForm";

/** Sentences for the codes the Google sign-in callback sends back. */
const GOOGLE_ERRORS: Record<string, string> = {
  "google-cancelled": "Google sign-in was cancelled.",
  "google-state": "That Google sign-in link expired or was not started here. Please try again.",
  "google-unverified": "Google has not verified that email address, so we cannot use it to sign you in.",
  "google-conflict": "This email's LifeLedger account is already linked to a different Google account.",
  "google-off": "Google sign-in is not set up on this server. Use your email and password.",
  "google-failed": "Google sign-in did not work. Please try again, or use your email and password.",
};

const TABS = [
  { mode: "login", label: "Log in", href: AUTH.login, about: "For people who already have an account" },
  { mode: "signup", label: "Create account", href: AUTH.signup, about: "Free. Takes about two minutes" },
] as const;

export function AuthPopup({ google }: { google: boolean }) {
  const params = useSearchParams();
  const mode = params.get("auth");
  if (mode !== "login" && mode !== "signup") return null;
  return <Dialog mode={mode} role={params.get("role")} error={params.get("error")} google={google} />;
}

function Dialog({ mode, role, error, google }: { mode: "login" | "signup"; role: string | null; error: string | null; google: boolean }) {
  const router = useRouter();
  const [closing, setClosing] = useState(false);

  // Escape closes it, and the page behind does not scroll while it is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosing(true);
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, []);

  // After the closing animation: drop ?auth=… from the address, which removes the pop-up.
  const close = () => router.replace("/", { scroll: false });

  return (
    <div
      role="dialog"
      aria-modal
      aria-labelledby="auth-title"
      className={cx("fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-ink/45 backdrop-blur-sm sm:place-items-center sm:p-6", closing ? "animate-fade-out" : "animate-fade-in")}
      onAnimationEnd={(e) => { if (closing && e.target !== e.currentTarget) close(); }}
    >
      <div className={cx(
        "max-h-[94dvh] w-full overflow-y-auto rounded-t-[32px] bg-white px-5 pb-8 pt-5 shadow-[0_40px_80px_-24px_rgba(20,22,31,0.45)] sm:max-w-[480px] sm:rounded-[32px] sm:px-8 sm:pb-9 sm:pt-6",
        closing ? "animate-sheet-down sm:animate-pop-out" : "animate-sheet-up sm:animate-pop-in",
      )}>
        <div className="flex items-center justify-between">
          <Logo />
          <button
            type="button"
            onClick={() => setClosing(true)}
            title="Close and go back to the homepage. Nothing you typed is saved."
            className="grid size-10 place-items-center rounded-full text-nav transition-colors hover:bg-card hover:text-primary"
          >
            <Icon name="x" size={20} />
            <span className="sr-only">Close</span>
          </button>
        </div>

        {/* Switch between the two forms without closing the pop-up */}
        <nav aria-label="Log in or create an account" className="mt-5 grid grid-cols-2 gap-1 rounded-[16px] bg-card p-1">
          {TABS.map((t) => (
            <Link
              key={t.mode}
              href={t.href}
              scroll={false}
              replace
              title={t.about}
              aria-current={mode === t.mode ? "page" : undefined}
              className={cx(
                "grid h-11 place-items-center rounded-[12px] text-sm font-semibold transition-colors",
                mode === t.mode ? "bg-white text-primary shadow-[0_2px_8px_-2px_rgba(20,22,31,0.12)]" : "text-secondary hover:text-primary",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <div className="mt-7">
          {mode === "login"
            ? <LoginForm google={google} initialError={(error && GOOGLE_ERRORS[error]) || ""} />
            : <SignupForm initialRole={role === "counsellor" ? "COUNSELLOR" : "USER"} google={google} />}
        </div>
      </div>
    </div>
  );
}
