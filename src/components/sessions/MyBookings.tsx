"use client";
// "Your bookings" on the Sessions page: status of every request, open one, answer a proposed time,
// cancel (12-hour refund rule) and rate a completed session (1–5 stars + review).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx, type Tone } from "@/components/ui/primitives";

export type BookingRow = {
  id: string; counsellor: string; topic: string; when: string; feeText: string; status: string; statusLabel: string;
  rated: boolean; past: boolean; proposal: { slotId: string; when: string } | null;
};

export const STATUS_TONE: Record<string, Tone> = { PENDING: "amber", AWAITING_PAYMENT: "blue", CONFIRMED: "green", COMPLETED: "neutral", DECLINED: "red", CANCELLED: "red" };

export function MyBookings({ rows, currentId }: { rows: BookingRow[]; currentId?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState<BookingRow | null>(null);

  async function run(fn: () => Promise<unknown>, done?: string) {
    setError("");
    try {
      const r = (await fn()) as { rule?: string };
      setNote(r?.rule ?? done ?? "");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Your bookings</h2><span className="text-xs text-secondary">{rows.length} total</span></div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {note && <p className="mt-3 rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{note}</p>}
      {rows.length === 0 && <p className="mt-3 text-sm text-secondary">No bookings yet — find a counsellor and request a slot.</p>}
      <div className="mt-3 space-y-2">
        {rows.map((b) => (
          <div key={b.id} className={cx("rounded-inner bg-white p-4", b.id === currentId && "ring-2 ring-active")}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <b className="text-[15px]">{b.counsellor}</b>
              <Chip tone={STATUS_TONE[b.status]} dot>{b.proposal ? "New time proposed" : b.statusLabel}</Chip>
              <span className="ml-auto num text-sm font-semibold">{b.feeText}</span>
            </div>
            <p className="mt-1 text-xs text-secondary">{b.topic} · {b.when}</p>
            {b.proposal && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[12px] bg-blue-bg p-3 text-sm">
                <Icon name="clock" size={16} className="text-blue" />The counsellor proposed <b>{b.proposal.when}</b>
                <span className="ml-auto flex gap-2">
                  <Button size="sm" variant="primary" onClick={() => run(() => api(`/api/bookings/${b.id}/proposal`, { method: "PATCH", body: { accept: true } }), "New time accepted — pay once to confirm.")}>Accept</Button>
                  <Button size="sm" onClick={() => run(() => api(`/api/bookings/${b.id}/proposal`, { method: "PATCH", body: { accept: false } }), "Proposed time declined — the request is cancelled.")}>Decline</Button>
                </span>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {b.id !== currentId && <Button size="sm" variant="soft" icon="chevron-right" href={`/sessions?id=${b.id}`}>{b.status === "AWAITING_PAYMENT" ? "Open & pay" : "Open"}</Button>}
              {b.status === "AWAITING_PAYMENT" && <span className="text-xs text-secondary">Accepted — pay with SSLCommerz to confirm (bKash, Nagad or card).</span>}
              {["PENDING", "AWAITING_PAYMENT", "CONFIRMED"].includes(b.status) && !b.proposal && !b.past && (
                <Button size="sm" variant="ghost" icon="x" onClick={() => confirm("Cancel this booking? Paid sessions are refunded in full only 12+ hours before.") && run(() => api(`/api/bookings/${b.id}/cancel`, { body: {} }))}>Cancel</Button>
              )}
              {b.status === "COMPLETED" && !b.rated && <Button size="sm" variant="soft" icon="star" onClick={() => setRating(b)}>Rate session</Button>}
              {b.status === "COMPLETED" && b.rated && <span className="flex items-center gap-1 text-xs text-secondary"><Icon name="star" size={14} className="fill-amber text-amber" />Rated — thank you</span>}
            </div>
          </div>
        ))}
      </div>
      {rating && <RateModal booking={rating} onClose={() => setRating(null)} onDone={(text) => { setRating(null); setNote(text); router.refresh(); }} />}
    </Card>
  );
}

/** 1–5 stars and an optional review; the counsellor's average is recalculated on the server. */
export function RateModal({ booking, onClose, onDone }: { booking: { id: string; counsellor: string }; onClose: () => void; onDone: (text: string) => void }) {
  const [stars, setStars] = useState(5);
  const [review, setReview] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ newAverage: string; reviews: number }>(`/api/bookings/${booking.id}/review`, { body: { rating: stars, review: review.trim() || undefined } });
      onDone(`Thanks! ${booking.counsellor}'s average is now ${r.newAverage} from ${r.reviews} reviews.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={`Rate your session with ${booking.counsellor}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex justify-center gap-2" role="radiogroup" aria-label="Stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} onClick={() => setStars(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`} className="p-1">
              <Icon name="star" size={32} className={cx(n <= stars ? "fill-amber text-amber" : "text-line")} />
            </button>
          ))}
        </div>
        <Field label="Review (optional)"><textarea className={cx(inputClass, "h-24 py-2.5")} value={review} onChange={(e) => setReview(e.target.value)} maxLength={500} /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" className="w-full">Submit {stars}-star rating</Button>
      </form>
    </Modal>
  );
}

/** The "Rate session" header button on the session screen. */
export function RateButton({ booking, rated }: { booking: { id: string; counsellor: string }; rated: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(rated);
  if (done) return <Button variant="soft" icon="star" disabled>Rated</Button>;
  return (
    <>
      <Button variant="soft" icon="star" onClick={() => setOpen(true)}>Rate session</Button>
      {open && <RateModal booking={booking} onClose={() => setOpen(false)} onDone={() => { setOpen(false); setDone(true); router.refresh(); }} />}
    </>
  );
}
