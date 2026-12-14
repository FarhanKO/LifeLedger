// Help Center (shared common workflow): search and topics over the articles in the database,
// then the ways to reach a person. Every role can open it; each sees the guides meant for them.
import { ContactOptions } from "@/components/help/ContactOptions";
import { HelpSearch } from "@/components/help/HelpSearch";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";

export default async function HelpPage() {
  const user = await pageUser();
  const [center, tickets] = await Promise.all([
    support.helpCenter(user.role),
    user.role === "ADMIN" ? Promise.resolve([]) : support.myTickets(user.id),
  ]);
  const open = tickets.filter((t) => t.status !== "CLOSED").length;

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader
        title="Help & support"
        subtitle="Guides for every part of LifeLedger, and a real person when a guide is not enough"
        actions={user.role === "ADMIN"
          ? <Button variant="primary" icon="pencil" href="/admin/help">Manage articles</Button>
          : <><Button icon="inbox" href="/support">My requests{open > 0 ? ` (${open})` : ""}</Button><Button variant="primary" icon="mail" href="/support?new=1">Contact support</Button></>}
      />
      <HelpSearch initial={center} />
      <ContactOptions role={user.role} openTickets={open} />
    </>
  );
}
