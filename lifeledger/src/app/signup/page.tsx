// Sign-up page (common workflow): the shared photo frame around the sign-up form.
// /signup?role=counsellor opens with "I am a counsellor" already chosen (the homepage's "Apply as a counsellor").
import type { Metadata } from "next";
import festive from "@/assets/landing/festive-phone.jpg";
import { AuthShell } from "@/components/landing/AuthShell";
import { ssoMode } from "@/server/infra/sso";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Create your account · LifeLedger" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return (
    <AuthShell
      image={festive}
      alt="A young woman in a festive sari sitting on the grass, talking on her phone"
      title="Your plan starts here."
      points={["Free to start, no bank details needed", "A safety target that fits your income and family", "Verified counsellors when you need a person"]}
    >
      <SignupForm initialRole={role === "counsellor" ? "COUNSELLOR" : "USER"} google={ssoMode() !== "off"} />
    </AuthShell>
  );
}
