// Login page (common workflow): the shared photo frame around the login form.
import type { Metadata } from "next";
import sunset from "@/assets/landing/dhaka-sunset.jpg";
import { AuthShell } from "@/components/landing/AuthShell";
import { ssoMode } from "@/server/infra/sso";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in · LifeLedger" };

/** /login?error=<code> — sent back by the Google sign-in callback when something went wrong. */
const GOOGLE_ERRORS: Record<string, string> = {
  "google-cancelled": "Google sign-in was cancelled.",
  "google-state": "That Google sign-in link expired or was not started here. Please try again.",
  "google-unverified": "Google has not verified that email address, so we cannot use it to sign you in.",
  "google-conflict": "This email's LifeLedger account is already linked to a different Google account.",
  "google-off": "Google sign-in is not set up on this server. Use your email and password.",
  "google-failed": "Google sign-in did not work. Please try again, or use your email and password.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthShell
      image={sunset}
      alt="Dhaka's Hatirjheel lake at sunset, the buildings reflected in the water"
      title="Good to see you again."
      points={["See what is safe to spend today", "Bills and EMIs due this week, in one place", "Alerts before small problems grow"]}
    >
      <LoginForm google={ssoMode() !== "off"} initialError={(error && GOOGLE_ERRORS[error]) || ""} />
    </AuthShell>
  );
}
