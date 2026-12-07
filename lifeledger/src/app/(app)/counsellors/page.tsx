// 07 · Counsellor & Emergency Help Directory, Booking & Community Forum (Member 4 · Shifat Sharif).
// The server sends the first search + the first counsellor's week; the Directory re-searches on every filter.
import Link from "next/link";
import { Directory } from "@/components/counsellors/Directory";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip } from "@/components/ui/primitives";
import { addDays, today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as counsellors from "@/server/modules/counsellors/service";
import * as forum from "@/server/modules/forum/service";

const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function CounsellorsPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const user = await pageUser();
  const { book } = await searchParams; // "Book" from a verified answer in the community
  const [found, contacts, posts] = await Promise.all([counsellors.search(user.id, {}), counsellors.emergencyHelp(null), forum.posts(user.id, {})]);
  const first = found.counsellors.find((c) => c.id === book) ?? found.counsellors[0];
  const profile = first ? await counsellors.profile(first.id) : null;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i)).map((d, i) => ({ value: ymd(d), label: i === 0 ? "Today" : dayLabel.format(d) }));
  // The community card shows the most upvoted question that has an answer.
  const top = [...posts].filter((p) => p.topReply).sort((a, b) => b.upvotes - a.upvotes)[0];
  // One tile per emergency type for the red strip.
  const strip = contacts.filter((c, i) => contacts.findIndex((x) => x.type === c.type) === i).slice(0, 4);

  return (
    <>
      <TopBar search="Search counsellors, topics, languages…" initials={initials(user.name)} />
      <PageHeader
        title="Find a counsellor"
        subtitle="Verified professionals — credentials checked by LifeLedger admins"
        actions={<><Button icon="community" href="/community">Community forum</Button><Button variant="soft" icon="video" href="/sessions">My sessions</Button></>}
      />

      <Directory initial={found} initialProfile={profile} initialSelected={first?.id ?? ""} days={days} today={ymd(today())} />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <section className="rounded-[24px] bg-red-bg p-5">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold"><Icon name="alert" size={18} className="text-red" />Need help right now? <span className="text-xs font-normal text-secondary">Opens from Recovery Planner and Risk Alerts · maintained by admins</span></p>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            {strip.map((c) => (
              <Link key={c.id} href={`/emergency-help?type=${c.type}`} className="flex items-center gap-2 rounded-[14px] bg-white p-3 hover:ring-2 hover:ring-red/30">
                <Icon name={c.icon} size={17} className="shrink-0 text-red" />
                <span className="min-w-0"><b className="block text-sm">{c.title}</b><span className="block truncate text-[11px] text-secondary">{c.subtitle}</span></span>
              </Link>
            ))}
          </div>
          <Link href="/emergency-help" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-red">Open the Emergency Help Directory <Icon name="arrow-right" size={14} /></Link>
        </section>
        {top ? (
          <Card>
            <div className="flex items-center justify-between"><p className="caption">From the community</p><Link href={`/community?board=${encodeURIComponent(top.board)}`} className="text-xs text-blue">{top.board} board</Link></div>
            <Link href={`/community/${top.id}`} className="mt-2 block text-[15px] font-semibold hover:underline">&ldquo;{top.title}&rdquo;</Link>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-secondary">{top.topReply?.verified && <Chip tone="blue" dot>Verified Counsellor</Chip>}{top.topReply?.author}{top.topReply?.accepted && " · accepted"}</p>
            <p className="mt-2 flex gap-4 text-xs text-secondary"><span className="flex items-center gap-1"><Icon name="thumbs-up" size={14} />{top.upvotes}</span><span className="flex items-center gap-1"><Icon name="message" size={14} />{top.replyCount} replies</span>{top.anonymous && <span>Posted anonymously</span>}</p>
          </Card>
        ) : (
          <Card className="text-sm text-secondary">No community questions yet. <Link href="/community" className="font-semibold text-blue">Ask the first one</Link></Card>
        )}
      </div>
    </>
  );
}
