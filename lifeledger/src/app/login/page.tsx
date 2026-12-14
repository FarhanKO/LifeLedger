// Login page (common workflow): the shared photo frame around the login form.
import type { Metadata } from "next";
import sunset from "@/assets/landing/dhaka-sunset.jpg";
import { AuthShell } from "@/components/landing/AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in · LifeLedger" };

export default function LoginPage() {
  return (
    <AuthShell
      image={sunset}
      alt="Dhaka's Hatirjheel lake at sunset, the buildings reflected in the water"
      title="Good to see you again."
      points={["See what is safe to spend today", "Bills and EMIs due this week, in one place", "Alerts before small problems grow"]}
    >
      <LoginForm />
    </AuthShell>
  );
}
