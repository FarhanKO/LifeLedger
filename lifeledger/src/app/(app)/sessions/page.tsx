// 08 · Paid Consultations & Action Plans (Member 4 · Shifat Sharif).
// One session at a time (?id=…, default: the next upcoming one, else the latest completed): booking timeline,
// action plan, Google Meet, SSLCommerz payment + receipt, paid follow-ups and the ShareGrant consent card.
import { UserCallCard } from "@/components/sessions/CallCard";
import { MyBookings, RateButton, STATUS_TONE } from "@/components/sessions/MyBookings";
import { ActionPlan, CancelButton, PayPanel, ShareCard } from "@/components/sessions/SessionParts";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { ExpandCard, ExpandChevron, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as consultations from "@/server/modules/consultations/service";

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ id?: string; payment?: string }> }) {
  const user = await pageUser();
  const params = await searchParams;
  const bookings = await consultations.list(user);
  const id = params.id || (await consultations.defaultSessionId(user.id));
  const d = id ? await consultations.detail(user, id).catch(() => null) : null;

  if (!d) {
    return (
      <>
        <TopBar search="Search sessions, counsellors…" initials={initials(user.name)} />
        <PageHeader title="Sessions" subtitle="Your counselling sessions, payments and action plans" actions={<Button variant="primary" icon="search" href="/counsellors">Find a counsellor</Button>} />
        {params.id && <p className="mt-6 rounded-inner bg-amber-bg px-4 py-3 text-sm text-amber">That session was not found.</p>}
        <MyBookings rows={bookings} />
      </>
    );
  }
  const pay = d.payment;
  const receiptReady = pay?.validated;

  return (
    <>
      <TopBar search="Search sessions, counsellors…" initials={initials(user.name)} />
      <PageHeader
        title={`Session with ${d.counsellor}`}
        subtitle={`${d.topic} · ${d.when} · ${d.minutes} min · Google Meet`}
        actions={
          <>
            <Button icon="chevron-left" href="/counsellors">Find counsellors</Button>
            {receiptReady && <Button icon="download" href={`/receipts/${pay.tranId}`}>Download receipt</Button>}
            {d.status === "COMPLETED" && <RateButton booking={{ id: d.id, counsellor: d.counsellor }} rated={Boolean(d.review)} />}
          </>
        }
      />

      {params.payment === "success" && <Banner tone="green" icon="circle-check" text={`Payment validated by SSLCommerz — your session is ${d.statusLabel.toLowerCase()}${d.status === "CONFIRMED" ? " and it is in both calendars. Your counsellor starts the Google Meet call at the session time" : ""}.`} />}
      {params.payment === "failed" && <Banner tone="red" icon="x" text="The payment was not completed — nothing was charged and the booking is still waiting for payment. You can try again." />}

      {/* The latest step is the headline; every step opens on hover or click */}
      <ExpandCard hover className="mt-6">
        <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Booking status</h2><Chip tone={STATUS_TONE[d.status]} dot>{d.statusLabel}</Chip></div>
        {d.followUpOf && <p className="mt-1 text-xs text-secondary">Follow-up to your session on <a className="font-medium text-blue" href={`/sessions?id=${d.followUpOf.id}`}>{d.followUpOf.when}</a></p>}
        {d.timeline.length > 0 && <ExpandLink label={`Latest: ${d.timeline[d.timeline.length - 1].step} · see all ${d.timeline.length} steps`} hideLabel="Hide the steps" className="mt-2" />}
        <WhenOpen>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {d.timeline.map((step, i) => {
            const bad = /cancel|declin|not completed/i.test(step.step);
            return (
              <li key={i} className="flex items-center gap-2.5">
                <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-white", bad ? "bg-red" : "bg-green")}><Icon name={bad ? "x" : "check"} size={16} /></span>
                <span className="min-w-0"><b className="block text-[13px]">{step.step}</b><span className="block truncate text-[11px] text-secondary" title={step.detail ?? step.at}>{step.detail ?? step.at}</span></span>
              </li>
            );
          })}
        </ol>
        </WhenOpen>
      </ExpandCard>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        <div className="space-y-4">
          {["CONFIRMED", "COMPLETED"].includes(d.status) && <ActionPlan plan={d.actionPlan} counsellor={d.counsellor} editable />}
          {/* Side by side on tablets and wide screens; stacked at 1024–1279 px, where this column is narrow. */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <UserCallCard d={d} />
            <ExpandCard hover>
              <p className="flex items-center gap-3 font-semibold">
                <span className={cx("grid size-10 place-items-center rounded-[12px] bg-white", pay?.validated ? "text-green" : "text-amber")}><Icon name="banknote" size={18} /></span>
                <span className="min-w-0">{pay ? (pay.validated ? (pay.status === "REFUNDED" ? "Payment refunded" : "Payment validated") : `Payment ${pay.statusLabel.toLowerCase()}`) : "Not paid yet"}<span className="block truncate text-xs font-normal text-secondary">{pay ? `TrxID ${pay.tranId}` : `Fee ${d.feeText}`}</span></span>
                {pay && <ExpandChevron label="payment details" className="ml-auto" />}
              </p>
              <WhenOpen>
                {pay && <p className="mt-3 text-xs text-nav">{pay.amountText} · {pay.methodLabel} via SSLCommerz ({pay.mode}){pay.validatedAt ? ` · ${pay.validatedAt}` : ""}</p>}
                {pay?.refundText && <p className="mt-1 text-xs text-nav">Refunded {pay.refundText} · ref {pay.refundRefId}</p>}
                {pay?.validated && <Chip tone="green" dot className="mt-2">IPN + validation API ✓</Chip>}
              </WhenOpen>
              {receiptReady && <a href={`/receipts/${pay.tranId}`} className="mt-2 block text-xs font-semibold text-blue">View receipt</a>}
              {!pay && d.status === "PENDING" && <p className="mt-3 text-xs text-nav">You pay once the counsellor accepts.</p>}
            </ExpandCard>
          </div>
          {d.can.pay && (
            <Card hero>
              <div className="flex items-center justify-between"><p className="caption !text-blue">Pay to confirm</p><Chip tone="amber" dot>Awaiting payment</Chip></div>
              <p className="mt-2 text-lg font-semibold">{d.when} · {d.minutes} min</p>
              <PayPanel bookingId={d.id} feeText={d.feeText} mode={pay?.mode ?? "mock"} />
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {d.followUps.map((f) => (
            <Card key={f.id} hero>
              <div className="flex items-center justify-between"><p className="caption !text-blue">Follow-up {f.status === "AWAITING_PAYMENT" ? "proposed" : ""}</p><Chip tone={STATUS_TONE[f.status]} dot>{f.statusLabel}</Chip></div>
              <p className="mt-2 text-lg font-semibold">{f.when}</p>
              {f.note && <p className="mt-1 text-[13px] text-nav">{f.note}</p>}
              {f.status === "AWAITING_PAYMENT" ? <PayPanel bookingId={f.id} feeText={f.feeText} mode={pay?.mode ?? "mock"} /> : <Button size="sm" className="mt-3" icon="chevron-right" href={`/sessions?id=${f.id}`}>Open follow-up</Button>}
            </Card>
          ))}
          <ShareCard key={d.grant?.id ?? "none"} bookingId={d.id} counsellor={d.counsellor} grant={d.grant} canShare={d.can.share} />
          {d.review && (
            <Card>
              <p className="flex items-center gap-1 text-sm font-semibold">{Array.from({ length: d.review.rating }, (_, i) => <Icon key={i} name="star" size={16} className="fill-amber text-amber" />)}<span className="ml-1">Your rating</span></p>
              {d.review.review && <p className="mt-2 text-[13px] text-nav">&ldquo;{d.review.review}&rdquo;</p>}
            </Card>
          )}
          {d.can.cancel && <div className="flex flex-wrap gap-2"><CancelButton bookingId={d.id} paid={Boolean(pay?.validated)} /></div>}
        </div>
      </div>
      <MyBookings rows={bookings} currentId={d.id} />
    </>
  );
}

function Banner({ tone, icon, text }: { tone: "green" | "red"; icon: string; text: string }) {
  return <p className={cx("mt-6 flex items-start gap-2 rounded-[16px] px-4 py-3 text-sm font-medium", tone === "green" ? "bg-green-bg text-green" : "bg-red-bg text-red")}><Icon name={icon} size={18} className="mt-0.5 shrink-0" />{text}</p>;
}
