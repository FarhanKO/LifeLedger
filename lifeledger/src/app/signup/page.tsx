// Sign-up page (common workflow). /signup?role=counsellor opens with "I am a counsellor" already chosen
// (the homepage's "Apply as a counsellor").
import type { Metadata } from "next";
import { AuthPage } from "@/components/landing/AuthPage";
import { SignupForm } from "@/components/landing/SignupForm";
import { ssoMode } from "@/server/infra/sso";

export const metadata: Metadata = { title: "Create your account · LifeLedger" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return (
    <AuthPage>
      <SignupForm initialRole={role === "counsellor" ? "COUNSELLOR" : "USER"} google={ssoMode() !== "off"} />
    </AuthPage>
  );
}
