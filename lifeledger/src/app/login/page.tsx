// Login page (common workflow). The proxy sends signed-out visitors here, /api/auth/expired and "Log out" too,
// and Google sign-in comes back here with ?error=<code> when it fails; the code becomes a sentence above the form.
import type { Metadata } from "next";
import { AuthPage } from "@/components/landing/AuthPage";
import { LoginForm } from "@/components/landing/LoginForm";
import { ssoMode } from "@/server/infra/sso";

export const metadata: Metadata = { title: "Log in · LifeLedger" };

/** Sentences for the codes the Google sign-in callback sends back. */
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
    <AuthPage>
      <LoginForm google={ssoMode() !== "off"} initialError={(error && GOOGLE_ERRORS[error]) || ""} />
    </AuthPage>
  );
}
