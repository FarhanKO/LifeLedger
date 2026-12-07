// Counsellor session workspace (Member 4 · Shifat): one booking from the counsellor's side — timeline,
// Meet link, payment, action plan editor, private notes, complete / follow-up, and the shared summary.
import Link from "next/link";
import { PlanEditor, PrivateNotes, SessionActions, SharedSummary } from "@/components/desk/Workspace";
import { STATUS_TONE } from "@/components/sessions/MyBookings";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";
import * as counsellors from "@/server/modules/counsellors/service";

export default async function CounsellorSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  const d = await consultations.detail(user, (await params).id).catch(() => null);
  if (!d) {
    return (
      <>
        <TopBar search="Search requests…" initials={initials(user.name)} />
        <PageHeader title="Session" subtitle="Not found" actions={<Button icon="chevron-left" href="/counsellor">Back to desk</Button>} />
        <Card className="mt-6 text-sm text-secondary">This session doesn&apos;t exist or isn&apos;t one of yours.</Card>
      </>
    );
  }
  const listing = await counsellors.myListing(user.id);
  const pay = d.payment;

  return (
    <>
      <TopBar search="Search requests…" initials={initials(user.name)} />
      <PageHeader
        title={`Session with ${d.user ?? "user"}`}
        subtitle={`${d.topic} · ${d.when} · ${d.minutes} min`}
        actions={
          <>
            <Button icon="chevron-left" href="/counsellor">Desk</Button>
            {pay?.validated && <Button icon="file-text" href={`/receipts/${pay.tranId}`}>Receipt</Button>}
            {d.can.join && d.meetLink && <a href={d.meetLink} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-[14px] bg-ink px-4 text-[15px] font-semibold text-white"><Icon name="video" size={18} />Join Meet</a>}
          </>
        }
      />

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Booking</h2>
          <Chip tone={STATUS_TONE[d.status]} dot>{d.statusLabel}</Chip>
        </div>
        {d.note && <p className="mt-2 rounded-[12px] bg-white px-3 py-2 text-[13px] text-nav">&ldquo;{d.note}&rdquo;</p>}
        {d.followUpOf && <p className="mt-2 text-xs text-secondary">Follow-up to <Link className="font-medium text-blue" href={`/counsellor/sessions/${d.followUpOf.id}`}>{d.followUpOf.when}</Link></p>}
        <ol className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {d.timeline.map((s, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className={cx("grid size-7 shrink-0 place-items-center rounded-full text-white", /cancel|declin|not completed/i.test(s.step) ? "bg-red" : "bg-green")}><Icon name="check" size={14} /></span>
              <span className="min-w-0"><b className="block text-[13px]">{s.step}</b><span className="block truncate text-[11px] text-secondary">{s.detail ?? s.at}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-secondary">
          {pay ? `${pay.statusLabel} · ${pay.amountText} · ${pay.methodLabel} via SSLCommerz · TrxID ${pay.tranId}` : "Not paid yet"}
          {d.meeting ? ` · Meet ${d.meeting.link}` : ""}
        </p>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        <div className="space-y-4">
          <PlanEditor bookingId={d.id} plan={d.actionPlan} editable={d.can.plan} />
          <PrivateNotes bookingId={d.id} initial={d.privateNotes ?? ""} />
        </div>
        <div className="space-y-4">
          <SessionActions d={d} openSlots={listing.openSlots} feeTaka={listing.fee} />
          <SharedSummary grant={d.grant} />
          {d.followUps.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold">Follow-ups</h2>
              <div className="mt-2 space-y-2">
                {d.followUps.map((f) => (
                  <Link key={f.id} href={`/counsellor/sessions/${f.id}`} className="flex items-center justify-between gap-2 rounded-inner bg-white p-3 text-[13px] hover:ring-2 hover:ring-active">
                    <span>{f.when} · {f.feeText}</span><Chip tone={STATUS_TONE[f.status]}>{f.statusLabel}</Chip>
                  </Link>
                ))}
              </div>
            </Card>
          )}
          {d.review && <Card><p className="text-sm font-semibold">Rated {d.review.rating} / 5</p>{d.review.review && <p className="mt-1 text-[13px] text-nav">&ldquo;{d.review.review}&rdquo;</p>}</Card>}
        </div>
      </div>
    </>
  );
}
