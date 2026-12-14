// One Help Center article: its text (blocks from support/rules.articleBlocks), a button to the page it
// explains, "Was this helpful?", and more articles on the same topic.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/help/HelpSearch";
import { HelpfulVote } from "@/components/help/HelpfulVote";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Chip } from "@/components/ui/primitives";
import { ApiError } from "@/server/core/http";
import { pageUser } from "@/server/engine/policy/auth";
import * as support from "@/server/modules/support/service";

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await pageUser();
  const { slug } = await params;
  const a = await support.article({ id: user.id, role: user.role, name: user.name }, slug).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });

  return (
    <>
      <TopBar search="Search…" initials={initials(user.name)} />
      <nav className="mt-6 text-sm text-secondary" aria-label="Breadcrumb">
        <Link href="/help" className="inline-flex items-center gap-1 hover:text-primary"><Icon name="chevron-left" size={15} />Help & support</Link>
      </nav>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article>
          <Chip tone="blue">{a.topic}</Chip>
          <h1 className="mt-3 text-[26px] font-bold leading-tight sm:text-[28px]">{a.title}</h1>
          <p className="mt-2 text-[15px] leading-6 text-nav">{a.summary}</p>

          <div className="mt-6 space-y-4 text-[15px] leading-7 text-primary">
            {a.blocks.map((b, i) =>
              b.kind === "heading" ? <h2 key={i} className="pt-2 text-[18px] font-semibold">{b.text}</h2>
              : b.kind === "list" ? <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-muted">{b.items.map((item, j) => <li key={j}>{item}</li>)}</ul>
              : <p key={i}>{b.text}</p>,
            )}
          </div>

          {/* Admins read every guide but cannot open user or counsellor pages, so they get no link. */}
          {a.linkHref && user.role !== "ADMIN" && (
            <div className="mt-6"><Button variant="soft" icon="arrow-right" href={a.linkHref}>Open this page</Button></div>
          )}
          <p className="mt-6 text-xs text-muted">Last updated {a.updated}</p>
        </article>

        <aside className="space-y-4">
          <HelpfulVote slug={a.slug} initial={a.myVote} canContact={user.role !== "ADMIN"} />
          {a.related.length > 0 && (
            <div>
              <p className="mb-3 text-sm font-semibold">More on {a.topic}</p>
              <div className="space-y-2">{a.related.map((r) => <ArticleCard key={r.slug} a={r} />)}</div>
            </div>
          )}
          {user.role === "ADMIN" && (
            <p className="text-[13px] text-nav">{a.helpfulYes} found this helpful · {a.helpfulNo} did not. <Link href="/admin/help" className="font-semibold text-blue">Edit articles</Link></p>
          )}
        </aside>
      </div>
    </>
  );
}
