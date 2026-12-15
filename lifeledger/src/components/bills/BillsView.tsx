"use client";
// Bills screen (Figma 02): month calendar, Upcoming 30 days, bill-to-balance check,
// big-event countdown and the Google Calendar card. All changes go through the REST API.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { PageHeader } from "@/components/shell/PageHeader";
import type { Category, Wallet } from "@/components/tracker/types";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Progress, cx, type Tone } from "@/components/ui/primitives";
import { ExpandCard, ExpandChevron, WhenOpen } from "@/components/ui/ExpandCard";
import { useHeightTransition, useViewMode, useViewState } from "@/components/ui/Reveal";
import { BillModal } from "./BillModal";
import { EventModal, SetAsideModal } from "./EventModals";
import type { BalanceCheck, BigEvent, CalendarItem, CalendarMonth, CalendarPlan, CalendarStatus, Upcoming } from "./types";

type Props = {
  calendar: CalendarMonth;
  upcoming: Upcoming;
  balance: BalanceCheck;
  events: BigEvent[];
  calendarStatus: CalendarStatus;
  wallets: Wallet[];
  categories: Category[];
};

const PILL: Record<string, string> = {
  PAID: "bg-green-bg text-green",
  DUE: "bg-blue-bg text-blue",
  OVERDUE: "bg-red text-white",
  EVENT: "bg-violet-bg text-violet",
};

// Whole day box: red = something on it is overdue; otherwise the colour of the plan that falls on that day.
const FILL: Record<string, string> = {
  red: "bg-red-bg ring-1 ring-red/40",
  violet: "bg-violet-bg",
  amber: "bg-amber-bg",
  blue: "bg-blue-bg",
};
// Pills for other features' dates. Goals, life events and festivals sit on their coloured box, so they are white.
const PLAN_PILL: Record<string, string> = {
  goal: "bg-white/80 text-violet",
  life: "bg-white/80 text-amber",
  festival: "bg-white/80 text-blue",
  iou: "bg-blue-bg text-blue",
};
const PLAN_ICON: Record<string, string> = { goal: "target", life: "calendar-heart", festival: "moon", iou: "hand-coins" };

const EVENT_CHIP: Record<string, { tone: Tone; text: (e: BigEvent) => string }> = {
  READY: { tone: "green", text: () => "Ready" },
  ON_TRACK: { tone: "green", text: () => "On track" },
  BEHIND: { tone: "amber", text: (e) => `Behind by ${e.behindByText}` },
  URGENT: { tone: "red", text: (e) => `Urgent · behind ${e.behindByText}` },
};

export function BillsView({ calendar: initialCalendar, upcoming, balance, events, calendarStatus, wallets, categories }: Props) {
  const router = useRouter();
  // The server sends this month's calendar; other months are fetched from GET /api/bills/calendar.
  const [otherMonth, setOtherMonth] = useState<CalendarMonth | null>(null);
  const calendar = otherMonth ?? initialCalendar;
  const [billModal, setBillModal] = useState<{ id?: string } | null>(null);
  const [eventModal, setEventModal] = useState<{ event?: BigEvent } | null>(null);
  const [asideFor, setAsideFor] = useState<BigEvent | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  async function showMonth(month: string) {
    setBusy("month");
    try {
      setOtherMonth(month === initialCalendar.month ? null : await api<CalendarMonth>(`/api/bills/calendar?month=${month}`));
    } finally {
      setBusy("");
    }
  }

  async function act(label: string, fn: () => Promise<string>) {
    setBusy(label);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await fn() });
      router.refresh(); // re-renders this month, the upcoming list, balance check and countdown
      if (otherMonth) setOtherMonth(await api<CalendarMonth>(`/api/bills/calendar?month=${otherMonth.month}`));
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  const markPaid = (billId: string, dueOn: string) =>
    act(`pay-${billId}-${dueOn}`, async () => {
      const res = await api<{ bill: { name: string }; paid: { dueLabel: string; amountText: string }; wallet: { name: string; balanceText: string } }>(`/api/bills/${billId}/pay`, { body: { dueOn } });
      return `${res.bill.name} (${res.paid.dueLabel}) paid — ${res.paid.amountText} recorded in Transactions. ${res.wallet.name}: ${res.wallet.balanceText}.`;
    });

  const sync = () =>
    act("sync", async () => {
      if (!calendarStatus.connected) {
        const res = await api<{ authUrl?: string; message?: string }>("/api/calendar/connect", { method: "POST" });
        if (res.authUrl) {
          window.location.href = res.authUrl; // google mode → consent screen
          return "Opening Google…";
        }
      }
      const res = await api<{ billsSynced: number; eventsSynced: number; otherDates: number }>("/api/calendar/sync", { method: "POST" });
      return `Synced ${res.billsSynced} bills, ${res.eventsSynced} big events and ${res.otherDates} goals, life events, festivals and IOUs to Google Calendar.`;
    });

  // Upcoming list: the next 4 bills (Simple view) or all of them (Detailed view / "Show all").
  const { mode } = useViewMode();
  const [allUpcoming, setAllUpcoming] = useViewState((m) => m === "detailed");
  const upcomingRef = useHeightTransition<HTMLDivElement>(allUpcoming); // "Show N more" slides the list open
  const shown = allUpcoming ? upcoming.items : upcoming.items.slice(0, 4);
  const more = upcoming.items.slice(shown.length);
  const event = events[0];

  return (
    <>
      <PageHeader
        title="Bills & payment calendar"
        subtitle="Recurring payments, synced to your Google Calendar"
        actions={
          <>
            <Button icon="chevron-left" href="/transactions">Transactions</Button>
            <Button icon={busy === "sync" ? "loader" : "refresh"} onClick={sync} disabled={busy === "sync"}>
              {calendarStatus.connected ? "Synced with Google" : "Connect Google"}
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setBillModal({})}>Add bill</Button>
          </>
        }
      />

      {message && (
        <p className={cx("mt-4 rounded-[14px] px-4 py-3 text-sm", message.ok ? "bg-green-bg text-green" : "bg-red-bg text-red")}>{message.text}</p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          {/* Month calendar */}
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold">{calendar.label}</h2>
              <div className="flex gap-1.5">
                <button onClick={() => showMonth(calendar.prev)} className="grid size-8 place-items-center rounded-full bg-white hover:bg-active" aria-label="Previous month"><Icon name="chevron-left" size={16} /></button>
                <button onClick={() => showMonth(calendar.next)} className="grid size-8 place-items-center rounded-full bg-white hover:bg-active" aria-label="Next month"><Icon name="chevron-right" size={16} /></button>
              </div>
              <div className="ml-auto flex flex-wrap gap-1.5">
                <Chip tone="green" dot>Paid</Chip>
                <Chip tone="blue" dot>Due</Chip>
                <Chip tone="red" dot>Overdue</Chip>
                <Chip tone="violet" dot>Goal · event</Chip>
                <Chip tone="amber" dot>Life event</Chip>
                <Chip tone="blue" dot>Festival</Chip>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <div className={cx("min-w-[560px] transition-opacity", busy === "month" && "opacity-50")}>
                <div className="grid grid-cols-7 gap-2 pb-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="caption px-1">{d}</span>)}
                </div>
                <div className="grid gap-2">
                  {calendar.weeks.map((week, i) => (
                    <div key={i} className="grid grid-cols-7 gap-2">
                      {week.map((day) => (
                        <div key={day.date} className={cx("min-h-[88px] rounded-[14px] p-2", day.inMonth ? (day.fill ? FILL[day.fill] : "bg-white") : "bg-white/50", day.isToday && "ring-2 ring-ink")}
                          title={day.inMonth && day.plans.length ? day.plans.map((p) => `${p.title} · ${p.amountText}`).join("\n") : undefined}>
                          <span className={cx("grid size-6 place-items-center rounded-full text-xs font-semibold", day.isToday ? "bg-ink text-white" : day.inMonth ? "text-primary" : "text-muted")}>{day.day}</span>
                          {day.inMonth && (
                            <div className="mt-1 space-y-1">
                              {day.items.map((item) => <CalendarPill key={`${item.kind}-${item.id}`} item={item} onOpen={() => item.kind === "bill" ? setBillModal({ id: item.id }) : setEventModal({ event: events.find((e) => e.id === item.id) })} />)}
                              {day.plans.map((p) => <PlanPill key={p.key} plan={p} />)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Bill-to-balance check: the message; a click anywhere on it opens what is due and what is available */}
          <ExpandCard bare hover className={cx("flex flex-col gap-4 rounded-[24px] p-5 sm:flex-row sm:items-center", balance.ok ? "bg-green-bg" : "bg-red-bg")}>
            <span className={cx("grid size-10 shrink-0 place-items-center rounded-[12px] bg-white", balance.ok ? "text-green" : "text-red")}>
              <Icon name={balance.ok ? "circle-check" : "alert"} size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[15px] font-semibold">{balance.message}<ExpandChevron label="the numbers" className="hover:!bg-white/60" /></p>
              <WhenOpen>
                <p className="mt-0.5 text-[13px] text-nav">
                  Due before {balance.beforeLabel}: {balance.dueText} · Available in {listNames(balance.wallets)}: {balance.availableText}
                  {!balance.ok && <> · Short by {balance.shortText}</>}
                </p>
              </WhenOpen>
            </div>
            {!balance.ok && <Button href="/transactions" className="shrink-0">Move {balance.suggestedMoveText}</Button>}
          </ExpandCard>
        </div>

        <div className="space-y-4">
          {/* Upcoming 30 days */}
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Upcoming 30 days</h2>
              <Chip tone="ink">{upcoming.dueBeforeNextIncome.totalText} due</Chip>
            </div>
            <p className="mt-0.5 text-xs text-secondary">Before your next income on {upcoming.dueBeforeNextIncome.beforeLabel}</p>
            <div ref={upcomingRef} className="mt-3 space-y-2">
              {shown.map((item) => (
                <div key={`${item.billId}-${item.dueOn}`} className="flex items-center gap-3">
                  <span className={cx("grid w-11 shrink-0 rounded-[10px] bg-white py-1 text-center", item.status === "OVERDUE" && "bg-red-bg")}>
                    <span className={cx("text-[10px] font-semibold", item.status === "OVERDUE" ? "text-red" : "text-secondary")}>{item.tile.month}</span>
                    <span className="text-[15px] font-bold leading-4">{item.tile.day}</span>
                  </span>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setBillModal({ id: item.billId })}>
                    <span className="block truncate text-sm font-semibold">{item.name}</span>
                    <span className={cx("block truncate text-xs", item.status === "OVERDUE" ? "text-red" : item.urgent ? "text-amber" : "text-secondary")}>{item.label}</span>
                  </button>
                  <span className="text-right">
                    <span className="num block text-sm font-semibold">{item.amountText}</span>
                    <button onClick={() => markPaid(item.billId, item.dueOn)} disabled={busy !== ""} className="text-xs font-medium text-blue hover:underline disabled:opacity-50">
                      {busy === `pay-${item.billId}-${item.dueOn}` ? "Paying…" : "Mark paid"}
                    </button>
                  </span>
                </div>
              ))}
              {upcoming.items.length === 0 && <p className="rounded-inner bg-white p-4 text-center text-sm text-secondary">Nothing due in the next 30 days.</p>}
            </div>
            {more.length > 0 && (
              <button onClick={() => setAllUpcoming(true)} className="mt-3 block w-full truncate text-left text-xs text-secondary hover:text-primary">
                <b className="font-semibold text-blue">Show {more.length} more</b> · {more.slice(0, 3).map((m) => m.shortName).join(", ")}{more.length > 3 ? "…" : ""}
              </button>
            )}
            {allUpcoming && upcoming.items.length > 4 && mode === "simple" && (
              <button onClick={() => setAllUpcoming(false)} className="mt-3 text-xs font-semibold text-blue hover:underline">Show less</button>
            )}
          </Card>

          {/* Big-event countdown: days, name, date and the bar; a click anywhere on it opens the plan and buttons */}
          {event ? (
            <ExpandCard hero hover>
              <div className="flex items-center justify-between gap-2">
                <p className="caption !text-secondary">Big-event countdown</p>
                <span className="flex items-center gap-1">
                  <WhenOpen inline><Chip tone={EVENT_CHIP[event.status].tone} dot>{EVENT_CHIP[event.status].text(event)}</Chip></WhenOpen>
                  <ExpandChevron label="the plan for it" />
                </span>
              </div>
              <div className="mt-3 flex w-full items-center gap-3">
                <span className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-ink text-white">
                  <span className="text-center leading-none"><span className="block text-xl font-bold">{event.daysLeft}</span><span className="text-[10px]">days</span></span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[17px] font-semibold">{event.name}</span>
                  <span className="block truncate text-xs text-secondary">{event.eventLabel}{event.details ? ` · ${event.details}` : ""}</span>
                </span>
              </div>
              <WhenOpen>
                <div className="flex justify-between pt-4 text-xs">
                  <span className="font-medium">{event.savedText} of {event.targetText} set aside</span>
                  <span className="text-secondary">{event.percent}%</span>
                </div>
              </WhenOpen>
              <Progress value={event.percent} className="mt-3" />
              <WhenOpen>
                <p className="mt-3 text-xs leading-5 text-nav">
                  Set aside {event.perWeekText} a week to be ready. Reminders:{" "}
                  {event.reminders.map((r) => (r.sent ? `${r.days} days ✓` : `${r.days} days on ${r.onLabel}`)).join(" · ")}
                  {event.inGoogleCalendar && " · also in Google Calendar"}.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="primary" icon="plus" onClick={() => setAsideFor(event)}>Set aside</Button>
                  <Button size="sm" onClick={() => setEventModal({ event })}>Edit</Button>
                  <Button size="sm" onClick={() => setEventModal({})}>New event</Button>
                </div>
              </WhenOpen>
            </ExpandCard>
          ) : (
            <Card hero className="text-center">
              <p className="caption !text-secondary">Big-event countdown</p>
              <p className="mt-3 text-sm text-nav">A wedding, Eid or admission fee coming up? Plan for it here.</p>
              <Button size="sm" variant="primary" icon="plus" className="mt-3" onClick={() => setEventModal({})}>Add a big event</Button>
            </Card>
          )}

          {/* Google Calendar */}
          <Card className="!p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-white text-blue"><Icon name="calendar" size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{calendarStatus.connected ? "Google Calendar connected" : "Google Calendar"}</p>
                <p className="truncate text-xs text-secondary">{calendarStatus.summary}</p>
              </div>
              {calendarStatus.connected ? <Chip tone="green" dot>{calendarStatus.mode === "mock" ? "Live · mock" : "Live"}</Chip> : <Button size="sm" variant="soft" onClick={sync}>Connect</Button>}
            </div>
          </Card>
        </div>
      </div>

      {billModal && (
        <BillModal billId={billModal.id} wallets={wallets} categories={categories} onClose={() => setBillModal(null)} onSaved={(text) => { setBillModal(null); setMessage({ ok: true, text }); router.refresh(); }} />
      )}
      {eventModal && (
        <EventModal event={eventModal.event} onClose={() => setEventModal(null)} onSaved={(text) => { setEventModal(null); setMessage({ ok: true, text }); router.refresh(); }} />
      )}
      {asideFor && (
        <SetAsideModal event={asideFor} wallets={wallets} onClose={() => setAsideFor(null)} onSaved={(text) => { setAsideFor(null); setMessage({ ok: true, text }); router.refresh(); }} />
      )}
    </>
  );
}

function CalendarPill({ item, onOpen }: { item: CalendarItem; onOpen: () => void }) {
  return (
    <button onClick={onOpen} title={`${item.label} · ${item.amountText} · ${item.status.toLowerCase()}`} className={cx("block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium", PILL[item.status])}>
      {item.label}
    </button>
  );
}

/** A goal deadline, life event, festival or IOU due date; opens the page it belongs to. Red once it is overdue. */
function PlanPill({ plan }: { plan: CalendarPlan }) {
  return (
    <Link href={plan.href} title={`${plan.title} · ${plan.amountText}${plan.status === "OVERDUE" ? " · overdue" : plan.status === "DONE" ? " · done" : ""}`}
      className={cx("flex w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium",
        plan.status === "OVERDUE" ? "bg-red text-white" : plan.status === "DONE" ? "bg-green-bg text-green line-through" : PLAN_PILL[plan.kind])}>
      <Icon name={PLAN_ICON[plan.kind]} size={11} className="shrink-0" /><span className="truncate">{plan.label}</span>
    </Link>
  );
}

/** ["Cash","bKash","Nagad","DBBL Bank"] → "Cash, bKash, Nagad & DBBL Bank". */
function listNames(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : (names[0] ?? "your wallets");
}
