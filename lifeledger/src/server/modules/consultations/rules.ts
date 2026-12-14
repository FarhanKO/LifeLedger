// Paid-consultation rules (Member 4 · Shifat). Pure functions, unit-tested.
import type { Paisa } from "@/server/core/money";

export type Status = "PENDING" | "AWAITING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "DECLINED" | "CANCELLED";

/** Which status changes are allowed (anything else is refused with 409). */
const NEXT: Record<Status, Status[]> = {
  PENDING: ["AWAITING_PAYMENT", "DECLINED", "CANCELLED"],
  AWAITING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  DECLINED: [],
  CANCELLED: [],
};

export function canMove(from: Status, to: Status) {
  return NEXT[from].includes(to);
}

/**
 * Cancelling at least 12 hours before the session gives a full refund; later, no refund.
 * Unpaid = nothing to refund. If the counsellor cancels, the user always gets the full fee back.
 */
export function refundFor(paid: boolean, fee: Paisa, startsAt: Date, at: Date, byCounsellor = false): Paisa {
  if (!paid) return 0n;
  if (byCounsellor) return fee;
  const hours = (startsAt.getTime() - at.getTime()) / 3_600_000;
  return hours >= 12 ? fee : 0n;
}

/** New average rating (× 10, as stored) after one more review. */
export function newAverage(ratingX10: number, reviews: number, stars: number) {
  return Math.round((ratingX10 * reviews + stars * 10) / (reviews + 1));
}

/** Our transaction id for SSLCommerz: unique and traceable to the booking. */
export function tranIdFor(bookingId: string, at: Date) {
  return `LL${at.getTime().toString(36).toUpperCase()}${bookingId.slice(-6).toUpperCase()}`;
}

/** The platform keeps the admin-set commission; the counsellor earns the rest. */
export function feeSplit(fee: Paisa, commissionPct: number) {
  const commission = (fee * BigInt(commissionPct)) / 100n;
  return { commission, net: fee - commission };
}

/** Earnings page totals. A refunded payment earns nothing (the fee went back to the user). */
export function earnings(payments: { amount: Paisa; commissionPct: number; refunded: boolean }[]) {
  let gross = 0n, commission = 0n, net = 0n, refunded = 0n;
  for (const p of payments) {
    if (p.refunded) { refunded += p.amount; continue; }
    const s = feeSplit(p.amount, p.commissionPct);
    gross += p.amount; commission += s.commission; net += s.net;
  }
  return { gross, commission, net, refunded, sessions: payments.filter((p) => !p.refunded).length };
}

/** The parts of their finances a user can share with a counsellor (read-only, time-boxed). */
export const SECTIONS = ["cashflow", "budget", "debts", "emergencyFund", "simulations"] as const;
export type Section = (typeof SECTIONS)[number];

// ── The video call (Google Meet) ──

/** The counsellor can open the call this many minutes before the session starts. */
export const CALL_OPENS_MIN = 15;

/**
 * Where a session is in its call window: "early" until 15 minutes before the start, "open" until
 * the session's time is over, then "ended". Outside "open" nobody can start or join the call.
 */
export function callWindow(startsAt: Date, minutes: number, at: Date): "early" | "open" | "ended" {
  const opens = startsAt.getTime() - CALL_OPENS_MIN * 60_000;
  const ends = startsAt.getTime() + minutes * 60_000;
  if (at.getTime() < opens) return "early";
  return at.getTime() < ends ? "open" : "ended";
}

/**
 * A Google Meet room as a full https link, or null if it is not one. Accepts what people paste:
 * "meet.google.com/abc-defg-hij", with or without https:// and a trailing ?query.
 */
export function meetUrl(link: string | null | undefined): string | null {
  const m = link?.trim().match(/^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#].*)?$/i);
  return m ? `https://meet.google.com/${m[1].toLowerCase()}` : null;
}
