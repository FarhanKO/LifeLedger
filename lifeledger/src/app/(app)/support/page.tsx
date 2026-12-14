// My support requests (users and counsellors). Admins answer requests on /admin/support instead.
import { redirect } from "next/navigation";
import { SupportRequests } from "@/components/help/SupportRequests";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import { CATEGORIES } from "@/server/modules/support/rules";
import * as support from "@/server/modules/support/service";

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await pageUser();
  if (user.role === "ADMIN") redirect("/admin/support");
  const [tickets, { new: startNew }] = await Promise.all([support.myTickets(user.id), searchParams]);

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader
        title="Support requests"
        subtitle="Questions to the LifeLedger team and their replies. We email you when we answer."
        actions={<Button icon="help" href="/help">Help Center</Button>}
      />
      <SupportRequests tickets={tickets} categories={CATEGORIES} startOpen={startNew === "1"} />
    </>
  );
}
