// Counsellor desk (Member 4 · Shifat): the counsellor's own listing, availability, leave and requests.
import { Desk } from "@/components/desk/Desk";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button, Card } from "@/components/ui/primitives";
import { today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import * as counsellors from "@/server/modules/counsellors/service";

export default async function CounsellorDeskPage() {
  const user = await pageUser();
  const listing = await counsellors.myListing(user.id).catch(() => null);
  const requests = listing ? await consultations.list({ id: user.id, role: user.role, name: user.name }) : [];
  return (
    <>
      <TopBar search="Search requests…" initials={initials(user.name)} />
      <PageHeader title="Counsellor desk" subtitle="Your requests, weekly availability, leave days and service listing" actions={<Button icon="community" href="/community">Answer in the community</Button>} />
      {listing ? <Desk listing={listing} requests={requests} today={ymd(today())} /> : <Card className="mt-6 text-sm text-secondary">This login has no counsellor application. Sign up as a counsellor to apply.</Card>}
    </>
  );
}
