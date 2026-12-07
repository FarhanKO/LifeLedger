// 03 · Life-Stage Onboarding & Financial Assessment (Member 2 · Nafis). A sidebar-less wizard.
// The server loads the latest version; the Wizard saves each step through the assessment API.
import { redirect } from "next/navigation";
import { Wizard } from "@/components/onboarding/Wizard";
import { toTaka } from "@/server/core/money";
import { pageUser } from "@/server/engine/policy/auth";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function OnboardingPage() {
  const user = await pageUser();
  if (user.role !== "USER") redirect("/");
  const [latest, versions, wallets] = await Promise.all([onboarding.latest(user.id), onboarding.versions(user.id), tracker.walletTotal(user.id)]);

  return (
    <main className="mx-auto min-h-screen max-w-[1344px] px-4 py-6 sm:px-12 sm:py-8">
      <Wizard initial={latest} versions={versions} walletTotal={toTaka(wallets.total)} />
    </main>
  );
}
