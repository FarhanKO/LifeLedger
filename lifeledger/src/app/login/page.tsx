// /login has no page of its own: logging in is a pop-up over the homepage (components/landing/AuthPopup).
// This address still works (the proxy sends logged-out visitors here, and Google sign-in sends errors here):
// it opens the homepage with the pop-up, passing on ?error=<code>.
import { redirect } from "next/navigation";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  redirect(error ? `/?auth=login&error=${encodeURIComponent(error)}` : "/?auth=login");
}
