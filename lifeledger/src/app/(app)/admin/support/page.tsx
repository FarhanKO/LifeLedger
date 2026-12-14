// Admin · support queue: every request, high priority first, then the earliest promised reply.
// ?status=OPEN|ANSWERED|CLOSED filters it (default: needs a reply).
import Link from "next/link";
import { STATUS_TEXT } from "@/components/help/types";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, cx, Empty } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";

const FILTERS = ["OPEN", "ANSWERED", "CLOSED"] as const;
type Filter = (typeof FILTERS)[number];

export default async function SupportQueuePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await pageUser();
  const { status } = await searchParams;
  const filter: Filter = FILTERS.includes(status as Filter) ? (status as Filter) : "OPEN";
  const q = await support.queue(filter);

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <PageHeader
        title="Support queue"
        subtitle={`${q.counts.OPEN} need a reply${q.overdue ? ` · ${q.overdue} overdue` : ""} · support hours Sun–Thu, 9 am–5 pm`}
        actions={<Button icon="pencil" href="/admin/help">Help articles</Button>}
      />
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/support?status=${f}`} role="tab" aria-selected={f === filter}
            className={cx("inline-flex h-10 items-center gap-2 rounded-[14px] px-4 text-sm font-medium", f === filter ? "bg-ink text-white" : "bg-card hover:bg-active")}>
            {STATUS_TEXT[f].staff}<span className="opacity-60">{q.counts[f]}</span>
          </Link>
        ))}
      </div>

      <Card className="mt-4">
        {q.tickets.length === 0 ? (
          <Empty icon="circle-check" text={filter === "OPEN" ? "Nothing waiting — every request has a reply." : "No requests here."} />
        ) : (
          <ul className="space-y-2">
            {q.tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/support/${t.id}`} className="flex flex-col gap-2 rounded-inner bg-white p-4 transition-colors hover:bg-active sm:flex-row sm:items-center">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-secondary">
                      <span className="font-semibold text-nav">{t.ref}</span>· {t.categoryLabel} · {t.requester.name} ({t.requester.role.toLowerCase()})
                    </span>
                    <span className="mt-1 block truncate text-[15px] font-semibold">{t.subject}</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                    {t.priority === "HIGH" && <Chip tone="red">Priority</Chip>}
                    {t.status === "OPEN"
                      ? <Chip tone={t.overdue ? "red" : "amber"} dot>{t.overdue ? "Overdue · was due" : "Reply by"} {t.responseDue}</Chip>
                      : <span className="text-secondary">Last activity {t.lastActivity}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
