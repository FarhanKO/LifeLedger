"use client";
// Booking panel (Figma 07, right column): pick a day and an open slot, a topic and a short note,
// then POST /api/bookings. Booked slots show as "Unavailable"; leave days are greyed out.
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx } from "@/components/ui/primitives";
import { AVATAR, type CounsellorCard, type Profile } from "./types";
import { Picker } from "@/components/ui/Picker";

/** "2026-11-09" + 7 days → "2026-11-16" (plain calendar maths in UTC). */
const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

type Booked = { id: string; counsellor: string; when: string; feeText: string; message: string };

export function BookingPanel({ counsellor, initial, today, onBooked }: { counsellor: CounsellorCard; initial: Profile | null; today: string; onBooked?: () => void }) {
  const [from, setFrom] = useState(today);
  const [profile, setProfile] = useState<Profile | null>(initial);
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState("");
  const [topic, setTopic] = useState(counsellor.specializations[0] ?? "General money check-up");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<Booked | null>(null);

  // Load the week (again) when the counsellor or the week changes.
  useEffect(() => {
    if (initial && from === today && profile === initial) return;
    api<Profile>(`/api/counsellors/${counsellor.id}?from=${from}`).then(setProfile).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counsellor.id, from]);

  const week = profile?.week ?? [];
  const firstOpen = week.find((d) => d.slots.some((s) => s.available));
  const current = week.find((d) => d.date === day) ?? firstOpen ?? week[0];
  const leave = week.filter((d) => d.onLeave);

  async function request() {
    setBusy(true);
    setError("");
    try {
      const b = await api<Booked>("/api/bookings", { body: { slotId: slot, topic, note: note.trim() || undefined } });
      setBooked(b);
      setDay(current?.date ?? ""); // stay on this day so the slot visibly turns "Unavailable"
      setSlot("");
      setProfile(await api<Profile>(`/api/counsellors/${counsellor.id}?from=${from}`)); // the slot now shows as Unavailable
      onBooked?.(); // the card's "next open slot" changes too
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className={cx("grid size-11 place-items-center rounded-full text-sm font-semibold", AVATAR[counsellor.tone])}>{counsellor.initials}</span>
        <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">Book {counsellor.name}</p><p className="text-xs text-secondary">{counsellor.minutes} min · Google Meet · {counsellor.feeText}</p></div>
        <div className="flex gap-1">
          <button aria-label="Previous week" disabled={from <= today} onClick={() => { setFrom(plusDays(from, -7)); setDay(""); setSlot(""); }} className="grid size-8 place-items-center rounded-full bg-white disabled:opacity-40"><Icon name="chevron-left" size={16} /></button>
          <button aria-label="Next week" disabled={from > today} onClick={() => { setFrom(plusDays(from, 7)); setDay(""); setSlot(""); }} className="grid size-8 place-items-center rounded-full bg-white disabled:opacity-40"><Icon name="chevron-right" size={16} /></button>
        </div>
      </div>

      {!profile ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-secondary"><Icon name="loader" size={16} className="animate-spin" />Loading slots…</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {week.map((d) => (
              <button key={d.date} disabled={d.onLeave} onClick={() => { setDay(d.date); setSlot(""); }} title={d.onLeave ? "On leave" : undefined}
                className={cx("rounded-[12px] py-2 text-center text-xs", d.date === current?.date ? "bg-ink text-white" : "bg-white", d.onLeave && "text-muted")}>
                {d.weekday}<b className="block text-base">{d.day}</b>
              </button>
            ))}
          </div>
          <p className="mt-3 flex justify-between text-xs"><b>{current?.weekday} {current?.day}</b>{leave.length > 0 && <span className="text-secondary">{leave.map((d) => `${d.weekday} ${d.day}`).join(", ")} · on leave</span>}</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {current?.slots.map((s) => (
              <button key={s.id} disabled={!s.available} onClick={() => setSlot(s.id)}
                className={cx("rounded-[12px] py-2.5 text-[13px] font-medium", s.id === slot ? "bg-ink text-white" : "bg-white", !s.available && "text-muted")}>
                <span className={cx(!s.available && "line-through")}>{s.time}</span>{!s.available && <span className="block text-[10px]">Unavailable</span>}
              </button>
            ))}
            {current && current.slots.length === 0 && <p className="col-span-3 rounded-[12px] bg-white p-3 text-center text-xs text-secondary">{current.onLeave ? "On leave this day" : "No slots this day"}</p>}
          </div>
        </>
      )}

      <label className="mt-3 block rounded-[14px] bg-white px-3 py-2 text-xs">
        <span className="text-secondary">Topic</span>
        <Picker variant="plain" label="Topic" value={topic} onChange={setTopic} className="mt-0.5 !flex" buttonClassName="w-full text-sm font-medium text-primary"
          options={[...counsellor.specializations, "General money check-up"].map((t) => ({ value: t, label: t }))} />
      </label>
      <label className="mt-2 block rounded-[14px] bg-white px-3 py-2 text-xs"><span className="text-secondary">Short note (optional)</span>
        <textarea maxLength={400} placeholder="What would you like help with?" className="mt-1 h-14 w-full resize-none bg-transparent text-[13px] outline-none" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="mt-3 flex justify-between text-xs text-secondary">You pay after the counsellor accepts <b className="num text-base text-primary">{counsellor.feeText}</b></p>
      {error && <p className="mt-2 rounded-[12px] bg-red-bg px-3 py-2 text-xs text-red">{error}</p>}
      {booked ? (
        <div className="mt-3 rounded-[14px] bg-green-bg p-3 text-xs text-green">
          <b className="block text-sm">Request sent · {booked.when}</b>
          {booked.message} <Link href="/sessions" className="font-semibold underline">See my bookings</Link>
        </div>
      ) : null}
      <Button variant="primary" icon={busy ? "loader" : "calendar"} className="mt-3 w-full" disabled={!slot || busy} onClick={request}>Request booking</Button>
      <p className="mt-2 text-center text-[11px] text-secondary">Free cancellation up to 12 hours before · bKash, Nagad or card</p>
    </Card>
  );
}
