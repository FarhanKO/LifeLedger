// /signup has no page of its own: signing up is a pop-up over the homepage (components/landing/AuthPopup).
// /signup?role=counsellor opens it with "I am a counsellor" already chosen.
import { redirect } from "next/navigation";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  redirect(role === "counsellor" ? "/?auth=signup&role=counsellor" : "/?auth=signup");
}
