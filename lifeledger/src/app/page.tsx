// Public homepage. Visitors without a session see it; logged-in people never do, because the proxy sends
// them straight to their own home (/dashboard, /counsellor or /admin).
// Every "Log in" / "Create free account" button opens the pop-up here (?auth=login or ?auth=signup).
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPopup } from "@/components/landing/AuthPopup";
import { Counsellors } from "@/components/landing/Counsellors";
import { Faq, FinalCta, Footer, Privacy } from "@/components/landing/Closing";
import { Features } from "@/components/landing/Features";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Intro } from "@/components/landing/Intro";
import { LifeStages } from "@/components/landing/LifeStages";
import { Nav } from "@/components/landing/Nav";
import { RunwayCalculator } from "@/components/landing/RunwayCalculator";
import { ssoMode } from "@/server/infra/sso";
import * as counsellors from "@/server/modules/counsellors/service";

export const metadata: Metadata = {
  title: "LifeLedger · Money planning for life in Bangladesh",
  description: "Track cash, bKash, Nagad and bank in one plan. Know what is safe to spend, get reminded before bills, and see how long your savings would last.",
};

// The counsellors are read live from the database on every visit.
export const dynamic = "force-dynamic";

async function loadCounsellors() {
  try {
    return await counsellors.showcase(3);
  } catch {
    // The homepage must still open if the database is unreachable; the counsellor list is simply left out.
    return null;
  }
}

export default async function HomePage() {
  const team = await loadCounsellors();
  return (
    <div className="landing overflow-x-clip">
      <Intro />
      <Nav />
      <main>
        <Hero />
        <LifeStages />
        <Features counsellor={team?.counsellors[0] ?? null} />
        <HowItWorks />
        <RunwayCalculator />
        <Counsellors team={team} />
        <Privacy />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      {/* Suspense: the pop-up reads the address (?auth=…), which is only known in the browser */}
      <Suspense>
        <AuthPopup google={ssoMode() !== "off"} />
      </Suspense>
    </div>
  );
}
