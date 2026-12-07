"use client";
// Counsellor desk: answer booking requests (accept, decline, propose a new time, complete),
// edit the service listing, weekly availability and leave days. All changes go through /api/counsellor/*.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { SPECIALIZATIONS, LANGUAGES } from "@/components/counsellors/types";
import { STATUS_TONE } from "@/components/sessions/MyBookings";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";

export type Listing = {
  name: string; credential: string; experienceYears: number; about: string | null; specializations: string[]; languages: string[];
  fee: number; feeText: string; minutes: number; status: string; reviewNote: string | null; rating: string; reviews: number;
  availability: { id: string; weekday: number; weekdayLabel: string; time: string }[];
  leaves: { id: string; day: string; label: string }[];
  openSlots: { id: string; label: string }[];
};
export type Request = { id: string; user: string | null; topic: string; note: string | null; when: string; feeText: string; status: string; statusLabel: string; past: boolean; proposal: { when: string } | null };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function Desk({ listing, requests, today }: { listing: Listing; requests: Request[]; today: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function run(fn: () => Promise<unknown>, done: string) {
    setError("");
    setSaved("");
    try { await fn(); setSaved(done); router.refresh(); } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="mt-6 space-y-4">
      {listing.status === "PENDING" && <Banner tone="amber" icon="clock" text="Your application is waiting for an admin to check your credentials. You appear in the directory once approved — you can prepare your listing now." />}
      {listing.status === "REJECTED" && <Banner tone="red" icon="x" text={`Your application was not approved: ${listing.reviewNote ?? "no reason given"}. Update your details and contact support.`} />}
      {listing.status === "APPROVED" && <Banner tone="green" icon="badge-check" text={`Verified and listed in the directory · ★ ${listing.rating} (${listing.reviews} reviews) · ${listing.openSlots.length} open slots in the next 2 weeks`} />}
      {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {saved && <p className="rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{saved}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_380px]">
        <Requests requests={requests} openSlots={listing.openSlots} run={run} />
        <div className="space-y-4">
          <Availability listing={listing} run={run} />
          <Leaves listing={listing} today={today} run={run} />
        </div>
      </div>
      <ListingForm listing={listing} run={run} />
    </div>
  );
}

type Run = (fn: () => Promise<unknown>, done: string) => Promise<void>;

function Banner({ tone, icon, text }: { tone: "amber" | "red" | "green"; icon: string; text: string }) {
  const bg = { amber: "bg-amber-bg text-amber", red: "bg-red-bg text-red", green: "bg-green-bg text-green" }[tone];
  return <p className={cx("flex items-start gap-2 rounded-[16px] px-4 py-3 text-sm font-medium", bg)}><Icon name={icon} size={18} className="mt-0.5 shrink-0" />{text}</p>;
}

function Requests({ requests, openSlots, run }: { requests: Request[]; openSlots: Listing["openSlots"]; run: Run }) {
  const [proposing, setProposing] = useState<string | null>(null);
  const [slotId, setSlotId] = useState("");
  const active = requests.filter((r) => ["PENDING", "AWAITING_PAYMENT", "CONFIRMED"].includes(r.status));
  const history = requests.filter((r) => !active.includes(r)).slice(0, 6);
  const respond = (id: string, body: object, done: string) => run(() => api(`/api/bookings/${id}/respond`, { method: "PATCH", body }), done);

  return (
    <Card>
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Booking requests</h2><Chip tone="ink">{requests.filter((r) => r.status === "PENDING").length} pending</Chip></div>
      {active.length === 0 && <p className="mt-3 text-sm text-secondary">No open requests right now.</p>}
      <div className="mt-3 space-y-2">
        {active.map((r) => (
          <div key={r.id} className="rounded-inner bg-white p-4">
            <div className="flex flex-wrap items-center gap-2"><b>{r.user ?? "User"}</b><Chip tone={STATUS_TONE[r.status]} dot>{r.proposal ? "Waiting for the user" : r.statusLabel}</Chip><span className="ml-auto num text-sm font-semibold">{r.feeText}</span></div>
            <p className="mt-1 text-xs text-secondary">{r.topic} · {r.when}</p>
            {r.note && <p className="mt-2 rounded-[10px] bg-card px-3 py-2 text-[13px] text-nav">&ldquo;{r.note}&rdquo;</p>}
            {r.proposal && <p className="mt-2 text-xs text-blue">You proposed {r.proposal.when}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status === "PENDING" && !r.proposal && (
                <>
                  <Button size="sm" variant="primary" icon="check" onClick={() => respond(r.id, { action: "ACCEPT" }, "Accepted — the user can now pay.")}>Accept</Button>
                  <Button size="sm" icon="x" onClick={() => respond(r.id, { action: "DECLINE" }, "Declined — the slot is open again.")}>Decline</Button>
                  <Button size="sm" variant="soft" icon="clock" onClick={() => { setProposing(r.id); setSlotId(openSlots[0]?.id ?? ""); }}>Propose new time</Button>
                </>
              )}
              {r.status === "CONFIRMED" && r.past && <Button size="sm" variant="primary" icon="circle-check" onClick={() => run(() => api(`/api/bookings/${r.id}/complete`, { body: {} }), "Marked as completed — the user can rate it now.")}>Mark completed</Button>}
              {r.status === "AWAITING_PAYMENT" && <span className="text-xs text-secondary">Waiting for the user&apos;s payment.</span>}
              {r.status !== "PENDING" && <Button size="sm" variant="ghost" icon="chevron-right" href={`/counsellor/sessions/${r.id}`}>Open session</Button>}
            </div>
            {proposing === r.id && (
              <div className="mt-3 flex flex-wrap items-end gap-2 rounded-[12px] bg-blue-bg p-3">
                <Field label="One of your open slots">
                  <select className={cx(inputClass, "min-w-[220px]")} value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                    {openSlots.length === 0 && <option value="">No open slots — add availability</option>}
                    {openSlots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </Field>
                <Button variant="primary" disabled={!slotId} onClick={() => { respond(r.id, { action: "PROPOSE", slotId }, "New time proposed — the user will accept or decline."); setProposing(null); }}>Send</Button>
                <Button variant="ghost" onClick={() => setProposing(null)}>Cancel</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      {history.length > 0 && (
        <>
          <p className="caption mt-5">Recent</p>
          <div className="mt-2 divide-y divide-line">
            {history.map((r) => <Link key={r.id} href={`/counsellor/sessions/${r.id}`} className="flex items-center justify-between gap-2 py-2 text-[13px] hover:text-blue"><span className="min-w-0 truncate">{r.user} · {r.topic} · {r.when}</span><Chip tone={STATUS_TONE[r.status]}>{r.statusLabel}</Chip></Link>)}
          </div>
        </>
      )}
    </Card>
  );
}

function Availability({ listing, run }: { listing: Listing; run: Run }) {
  const [weekday, setWeekday] = useState(2);
  const [time, setTime] = useState("19:00");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Weekly availability</h2>
      <p className="text-xs text-secondary">Slots are opened two weeks ahead from these times.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {listing.availability.length === 0 && <p className="text-sm text-secondary">No weekly times yet.</p>}
        {listing.availability.map((a) => (
          <span key={a.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white pl-3 pr-1 text-xs font-medium">
            {a.weekdayLabel.slice(0, 3)} {a.time}
            <button aria-label={`Remove ${a.weekdayLabel} ${a.time}`} onClick={() => run(() => api(`/api/counsellor/availability/${a.id}`, { method: "DELETE" }), `Removed ${a.weekdayLabel} ${a.time}.`)} className="grid size-6 place-items-center rounded-full hover:bg-card"><Icon name="x" size={13} /></button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <select aria-label="Weekday" className={inputClass} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
        <input aria-label="Time" type="time" className={cx(inputClass, "!w-32 shrink-0")} value={time} onChange={(e) => setTime(e.target.value)} />
        <Button icon="plus" onClick={() => run(() => api("/api/counsellor/availability", { body: { weekday, time } }), `Added every ${WEEKDAYS[weekday]} at ${time}.`)}>Add</Button>
      </div>
    </Card>
  );
}

function Leaves({ listing, today, run }: { listing: Listing; today: string; run: Run }) {
  const [day, setDay] = useState("");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Leave days</h2>
      <p className="text-xs text-secondary">Users see these days as &ldquo;on leave&rdquo;; no slots are offered.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {listing.leaves.length === 0 && <p className="text-sm text-secondary">No upcoming leave.</p>}
        {listing.leaves.map((l) => (
          <span key={l.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white pl-3 pr-1 text-xs font-medium">
            {l.label}
            <button aria-label={`Cancel leave on ${l.label}`} onClick={() => run(() => api(`/api/counsellor/leaves/${l.id}`, { method: "DELETE" }), `Leave on ${l.label} cancelled.`)} className="grid size-6 place-items-center rounded-full hover:bg-card"><Icon name="x" size={13} /></button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input aria-label="Leave day" type="date" min={today} className={inputClass} value={day} onChange={(e) => setDay(e.target.value)} />
        <Button icon="plus" disabled={!day} onClick={() => run(() => api("/api/counsellor/leaves", { body: { day } }), "Leave day added.")}>Add</Button>
      </div>
    </Card>
  );
}

function ListingForm({ listing, run }: { listing: Listing; run: Run }) {
  const [about, setAbout] = useState(listing.about ?? "");
  const [specs, setSpecs] = useState(listing.specializations);
  const [langs, setLangs] = useState(listing.languages);
  const [fee, setFee] = useState(String(listing.fee));
  const [minutes, setMinutes] = useState(String(listing.minutes));
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <Card>
      <h2 className="text-lg font-semibold">Service listing</h2>
      <p className="text-xs text-secondary">{listing.name} · {listing.credential} · {listing.experienceYears} years — credentials can only be changed by an admin.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <Field label="About you"><textarea className={cx(inputClass, "h-28 py-2.5")} maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Session fee (৳)"><input className={inputClass} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
            <Field label="Session length (min)"><input className={inputClass} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
          </div>
        </div>
        <div className="space-y-4">
          <div><p className="mb-1.5 text-xs font-medium text-secondary">Specialisations (up to 4)</p>
            <div className="flex flex-wrap gap-2">{SPECIALIZATIONS.map((s) => <button key={s} type="button" onClick={() => setSpecs(toggle(specs, s))} className={cx("h-9 rounded-full px-3 text-[13px] font-medium", specs.includes(s) ? "bg-ink text-white" : "bg-white")}>{s}</button>)}</div>
          </div>
          <div><p className="mb-1.5 text-xs font-medium text-secondary">Languages</p>
            <div className="flex flex-wrap gap-2">{LANGUAGES.map((l) => <button key={l} type="button" onClick={() => setLangs(toggle(langs, l))} className={cx("h-9 rounded-full px-3 text-[13px] font-medium", langs.includes(l) ? "bg-ink text-white" : "bg-white")}>{l}</button>)}</div>
          </div>
        </div>
      </div>
      <Button variant="primary" className="mt-4" icon="check"
        onClick={() => run(() => api("/api/counsellor/listing", { method: "PATCH", body: { about, specializations: specs, languages: langs, fee: Number(fee), minutes: Number(minutes) } }), "Listing saved.")}>Save listing</Button>
    </Card>
  );
}
