// Public homepage. Visitors without a session see it; logged-in people never do, because the proxy sends
// them straight to their own home (/dashboard, /counsellor or /admin).
// From here every button leads to /signup (create an account) or /login.
import type { Metadata } from "next";
import { Counsellors, type Helpline } from "@/components/landing/Counsellors";
import { Faq, FinalCta, Footer, Privacy } from "@/components/landing/Closing";
import { Features } from "@/components/landing/Features";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LifeStages } from "@/components/landing/LifeStages";
import { Nav } from "@/components/landing/Nav";
import { RunwayCalculator } from "@/components/landing/RunwayCalculator";
import * as counsellors from "@/server/modules/counsellors/service";

export const metadata: Metadata = {
  title: "LifeLedger · Money planning for life in Bangladesh",
  description: "Track cash, bKash, Nagad and bank in one plan. Know what is safe to spend, get reminded before bills, and see how long your savings would last.",
};

// Counsellors and helplines are read live from the database on every visit.
export const dynamic = "force-dynamic";

async function loadPublicData() {
  try {
    const [team, help] = await Promise.all([counsellors.showcase(3), counsellors.emergencyHelp(null)]);
    const helplines: Helpline[] = help.filter((h) => h.phone); // only entries you can call
    return { team, helplines };
  } catch {
    // The homepage must still open if the database is unreachable; those two parts are simply left out.
    return { team: null, helplines: [] };
  }
}

export default async function HomePage() {
  const { team, helplines } = await loadPublicData();
  return (
    <div className="landing overflow-x-clip">
      <Nav />
      <main>
        <Hero />
        <LifeStages />
        <Features counsellor={team?.counsellors[0] ?? null} />
        <HowItWorks />
        <RunwayCalculator />
        <Counsellors team={team} helplines={helplines} />
        <Privacy />
        <Faq />
        <FinalCta />
      </main>
      <Footer helplines={helplines} />
    </div>
  );
}
