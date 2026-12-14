// One support request with its conversation. Its owner and admins can open it; anyone else gets "not found".
import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketThread } from "@/components/help/TicketThread";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { ApiError } from "@/server/core/http";
import { pageUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  const { id } = await params;
  const t = await support.ticket({ id: user.id, role: user.role, name: user.name }, id).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const staff = user.role === "ADMIN";

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <nav className="mt-6 text-sm text-secondary" aria-label="Breadcrumb">
        <Link href={staff ? "/admin/support" : "/support"} className="inline-flex items-center gap-1 hover:text-primary">
          <Icon name="chevron-left" size={15} />{staff ? "Support queue" : "Support requests"}
        </Link>
      </nav>
      <PageHeader title={t.subject} subtitle={`${t.ref} · ${t.categoryLabel}`} />
      <TicketThread t={t} staff={staff} />
    </>
  );
}
