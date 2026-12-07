// Sidebar items that have no screen yet (Settings, Help).
import { notFound } from "next/navigation";
import { TopBar } from "@/components/shell/TopBar";
import { PageHeader } from "@/components/shell/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";

const PAGES: Record<string, { title: string; text: string; icon: string }> = {
  settings: { title: "Settings", text: "Account profile and settings are a shared workflow, coming soon.", icon: "settings" },
  help: { title: "Help & support", text: "Help articles are coming soon.", icon: "help" },
};

export default async function ComingSoon({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = PAGES[slug[0]];
  if (!page || slug.length > 1) notFound();
  const user = await pageUser();
  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader title={page.title} subtitle="Coming in a later module" />
      <Card className="mt-6 grid place-items-center gap-3 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-[16px] bg-white"><Icon name={page.icon} size={26} /></span>
        <p className="max-w-sm text-sm text-secondary">{page.text}</p>
        <Button variant="soft" icon="arrow-right" href="/transactions">Go to Transactions</Button>
      </Card>
    </>
  );
}
