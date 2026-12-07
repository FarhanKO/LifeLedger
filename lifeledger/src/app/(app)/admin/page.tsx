// Admin (common workflow): counsellor verification, forum moderation, the Emergency Help Directory
// and the consultation commission.
import { AdminPanel } from "@/components/admin/AdminPanel";
import { CommissionCard } from "@/components/admin/CommissionCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import * as counsellors from "@/server/modules/counsellors/service";
import * as forum from "@/server/modules/forum/service";

export default async function AdminPage() {
  const user = await pageUser();
  const [applications, reports, contacts, commission] = await Promise.all([counsellors.applications(), forum.reports(), counsellors.emergencyHelp(null), consultations.commissionPct()]);
  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader title="Admin" subtitle="Verify counsellors, review reported posts, maintain the Emergency Help Directory and set the commission" />
      <AdminPanel applications={applications} reports={reports} contacts={contacts} />
      <div className="mt-4"><CommissionCard current={commission} /></div>
    </>
  );
}
