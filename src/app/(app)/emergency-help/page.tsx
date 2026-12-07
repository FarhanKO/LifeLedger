// Emergency Help Directory (Member 4 · Shifat): opened from the counsellor page, the Recovery Planner
// and Risk Alerts with ?type=DEBT etc. The admin maintains the entries (see /admin).
import { HelpDirectory } from "@/components/help/HelpDirectory";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import { EMERGENCY_TYPES } from "@/server/modules/counsellors/rules";

export default async function EmergencyHelpPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = await pageUser();
  const { type } = await searchParams;
  const contacts = await counsellors.emergencyHelp(user);
  const initialType = EMERGENCY_TYPES.includes(type as never) ? type! : "MEDICAL";
  return (
    <>
      <TopBar search="Search help…" initials={initials(user.name)} />
      <PageHeader
        title="Emergency help"
        subtitle="Where to go right now, by type of emergency — maintained by LifeLedger admins"
        actions={<Button icon="chevron-left" href="/counsellors">Find counsellors</Button>}
      />
      <HelpDirectory contacts={contacts} initialType={initialType} />
    </>
  );
}
