// Settings (shared common workflow): profile, password & sign-in, alert settings (Member 3's alerts module),
// display & language, and "Your data" (export, delete account). Every value is read from and saved to the database.
import { AlertSettings } from "@/components/alerts/AlertsPanel";
import { DataCard } from "@/components/settings/DataCard";
import { DisplayCard } from "@/components/settings/DisplayCard";
import { ProfileCard } from "@/components/settings/ProfileCard";
import { SignInCard } from "@/components/settings/SignInCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import * as settings from "@/server/modules/settings/service";

export default async function SettingsPage() {
  const user = await pageUser();
  const [data, alertData] = await Promise.all([settings.overview(user.id), alerts.list(user.id)]);

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader
        title="Settings"
        subtitle="Your profile, sign-in, alerts, display and data"
        actions={<Button icon="help" href="/help">Help &amp; support</Button>}
      />
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <div className="min-w-0 space-y-4">
          <ProfileCard profile={data.profile} />
          <SignInCard profile={data.profile} />
          <DisplayCard data={data} />
          <DataCard hasPassword={data.profile.hasPassword} />
        </div>
        <div className="lg:self-start">
          {/* The same alert settings card as the Alerts page (saved to AlertPreference). */}
          <AlertSettings data={alertData} />
        </div>
      </div>
    </>
  );
}
