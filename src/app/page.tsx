import { redirect } from "next/navigation";
import { homeFor } from "@/server/core/home";
import { pageUser } from "@/server/engine/policy/auth";

// "/" sends each role to its own home (the tracker is the hub for users).
export default async function Home() {
  // (The proxy sends visitors without a session to /login before this runs.)
  redirect(homeFor((await pageUser()).role));
}
