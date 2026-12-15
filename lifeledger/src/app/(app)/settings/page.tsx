// Settings (shared common workflow): profile, password & sign-in, alert settings (Member 3's alerts module),
// display & language, and "Your data" (export, delete account). Every value is read from and saved to the database.
// Counsellors and admins get the same page without the money-only parts (alerts, data export, account deletion).
import { AlertSettings } from "@/components/alerts/AlertsPanel";
import { DataCard } from "@/components/settings/DataCard";
import { DisplayCard } from "@/components/settings/DisplayCard";
import { ProfileCard } from "@/components/settings/ProfileCard";
import { SignInCard } from "@/components/settings/SignInCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button, Card } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as alerts from "@/server/modules/alerts/service";
import * as settings from "@/server/modules/settings/service";

export default async function SettingsPage() {
  const user = await pageUser();
  const isUser = user.role === "USER";
  const [data, alertData] = await Promise.all([settings.overview(user.id), isUser ? alerts.list(user.id) : null]);

  return (
    <>
      <TopBar initials={initials(user.name)} />
      <PageHeader
        title="Settings"
        subtitle={isUser ? "Your profile, sign-in, alerts, display and data" : "Your profile, sign-in and display"}
        actions={<Button icon="help" href="/help">Help &amp; support</Button>}
      />
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        <div className="min-w-0 space-y-4">
          <ProfileCard profile={data.profile} />
          <SignInCard profile={data.profile} />
          <DisplayCard data={data} />
          {isUser && <DataCard hasPassword={data.profile.hasPassword} />}
        </div>
        <div className="lg:self-start">
          {alertData ? (
            // The same alert settings card as the Alerts page (saved to AlertPreference).
            <AlertSettings data={alertData} />
          ) : (
            <Card>
              <h2 className="text-lg font-semibold">Closing your account</h2>
              {user.role === "COUNSELLOR" ? (
                <>
                  <p className="mt-1 text-sm text-secondary">The LifeLedger team closes counsellor accounts, so your clients&apos; sessions and payments are settled first.</p>
                  <div className="mt-4"><Button size="sm" variant="soft" icon="arrow-right" href="/support">Send a support request</Button></div>
                </>
              ) : (
                <p className="mt-1 text-sm text-secondary">Admin accounts are managed by the LifeLedger team and can&apos;t be closed from here.</p>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
