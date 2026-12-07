// Member 3 · Taufiqur — Financial Risk Alerts (Resend email + Web Push). Alerts are raised by backend rules:
// the daily risk scan (cron) and a real-time check on every new transaction.
import { AlertInbox, AlertSettings, DeliveryLog } from "@/components/alerts/AlertsPanel";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { pageUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";

export default async function AlertsPage() {
  const user = await pageUser();
  const data = await alerts.list(user.id);
  return (
    <>
      <TopBar search="Search alerts…" initials={initials(user.name)} />
      <PageHeader title="Alerts" subtitle="Early warnings before money gets tight — by email, push and here" />
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <div className="space-y-4">
          <AlertInbox data={data} />
          <DeliveryLog data={data} />
        </div>
        <div className="lg:self-start">
          <AlertSettings data={data} />
        </div>
      </div>
    </>
  );
}
