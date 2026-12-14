// Member 4 · Shifat — Paid Consultations & Action Plans (SSLCommerz + Google Meet), ShareGrant consent.
import type { Booking, Counsellor, Payment, ShareGrant } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, toTaka, type Paisa } from "@/server/core/money";
import type { TokenUser } from "@/server/core/token";
import { addDays, daysBetween, dhakaDay, fmtDay, now, parseYmd, today, ymd } from "@/server/core/time";
import { createMeeting, removeMeeting } from "@/server/infra/calendar";
import { prisma } from "@/server/infra/db";
import { initPayment, paymentMode, refundPayment, validatePayment } from "@/server/infra/payments/sslcommerz";
import { slotLabel } from "@/server/modules/counsellors/service";
import { CALL_OPENS_MIN, callWindow, canMove, earnings, feeSplit, meetUrl, newAverage, refundFor, SECTIONS, tranIdFor, type Section, type Status } from "./rules";

type Event = { step: string; at: string; detail?: string };
type WithCounsellor = Booking & { counsellor: Counsellor; user?: { name: string } };
const LABEL: Record<string, string> = { PENDING: "Pending", AWAITING_PAYMENT: "Awaiting payment", CONFIRMED: "Confirmed", COMPLETED: "Completed", DECLINED: "Declined", CANCELLED: "Cancelled" };
const METHOD: Record<string, string> = { BKASH: "bKash", NAGAD: "Nagad", CARD: "Card" };
const PAY_LABEL: Record<string, string> = { INITIATED: "Started", VALID: "Paid", FAILED: "Failed", REFUNDED: "Refunded" };
const SECTION_LABEL: Record<Section, string> = { cashflow: "Cash-flow summary", budget: "Budget", debts: "Debts", emergencyFund: "Emergency-fund status", simulations: "Saved simulations" };
const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
const COMMISSION_KEY = "commissionPct";

function summary(b: WithCounsellor) {
  return {
    id: b.id, counsellor: b.counsellor.name, counsellorId: b.counsellorId, user: b.user?.name ?? null, topic: b.topic, note: b.note,
    when: slotLabel(b.startsAt), minutes: b.minutes, feeText: formatBDT(b.fee), status: b.status, statusLabel: LABEL[b.status],
    rated: b.rating !== null, past: b.startsAt <= now(), followUp: Boolean(b.followUpOfId),
  };
}

/** The new time a counsellor proposed (held for the user until they answer). */
async function proposal(b: Booking) {
  if (!b.proposedSlotId) return null;
  const slot = await prisma.counsellorSlot.findUnique({ where: { id: b.proposedSlotId } });
  return slot ? { slotId: slot.id, when: slotLabel(slot.startsAt) } : null;
}

/** Give a held slot back to the directory. */
async function freeSlot(slotId: string | null) {
  if (slotId) await prisma.counsellorSlot.updateMany({ where: { id: slotId }, data: { status: "OPEN" } });
}

/** The booking, if the caller is its user or its counsellor (anyone else gets 404). */
async function access(user: TokenUser, id: string) {
  const b = await prisma.booking.findUnique({
    where: { id },
    include: { counsellor: true, user: { select: { name: true } }, tasks: { orderBy: { sortOrder: "asc" } }, payments: { orderBy: { createdAt: "desc" } }, followUps: { orderBy: { startsAt: "asc" } } },
  });
  if (!b) throw notFound("Booking");
  const isUser = b.userId === user.id;
  const isCounsellor = user.role === "COUNSELLOR" && b.counsellor.userId === user.id;
  if (!isUser && !isCounsellor) throw notFound("Booking");
  return { b, isUser, isCounsellor };
}

async function move(b: Booking, to: Status, step: string, extra: Partial<Booking> = {}, detail?: string, more: Event[] = []) {
  if (!canMove(b.status as Status, to)) throw new ApiError(409, `A ${LABEL[b.status].toLowerCase()} booking can't become ${LABEL[to].toLowerCase()}`);
  const events = [...(b.events as Event[]), { step, at: now().toISOString(), detail }, ...more];
  return prisma.booking.update({ where: { id: b.id }, data: { ...extra, status: to, events }, include: { counsellor: true } });
}

const paidPayment = (payments: Payment[]) => payments.find((p) => p.status === "VALID" || p.status === "REFUNDED") ?? null;

function paymentDto(p: Payment) {
  return {
    tranId: p.tranId, status: p.status, statusLabel: PAY_LABEL[p.status], method: p.method, methodLabel: METHOD[p.method] ?? p.method,
    cardType: p.cardType, amountText: formatBDT(p.amount), validated: p.status === "VALID" || p.status === "REFUNDED",
    validatedAt: p.validatedAt ? when.format(p.validatedAt) : null,
    refundText: p.refundAmount !== null ? formatBDT(p.refundAmount) : null, refundRefId: p.refundRefId,
    mode: paymentMode(),
  };
}

function taskDto(t: { id: string; title: string; dueOn: Date; doneOn: Date | null; progress: number; progressLabel: string | null }) {
  const days = daysBetween(today(), t.dueOn);
  const tone = t.doneOn ? "green" : days < 0 ? "red" : days <= 7 ? "amber" : "blue";
  const due = t.doneOn ? "Done" : days < 0 ? `Overdue · ${fmtDay(t.dueOn)}` : days === 0 ? "Due today" : `Due ${fmtDay(t.dueOn)}`;
  return { id: t.id, title: t.title, dueOn: fmtDay(t.dueOn), dueYmd: ymd(t.dueOn), done: Boolean(t.doneOn), progress: t.progress, progressLabel: t.progressLabel, due, tone };
}

/** A user sees their bookings; a counsellor sees the requests made to them. */
export async function list(user: TokenUser) {
  const where = user.role === "COUNSELLOR" ? { counsellor: { userId: user.id } } : { userId: user.id };
  const rows = await prisma.booking.findMany({ where, include: { counsellor: true, user: { select: { name: true } } }, orderBy: { startsAt: "desc" } });
  return Promise.all(rows.map(async (b) => ({ ...summary(b), proposal: await proposal(b) })));
}

/** Everything about one session. The counsellor also gets their private notes; the user never does. */
export async function detail(user: TokenUser, id: string) {
  const { b, isCounsellor } = await access(user, id);
  const done = b.tasks.filter((t) => t.doneOn).length;
  const paid = paidPayment(b.payments);
  const grant = await prisma.shareGrant.findFirst({ where: { userId: b.userId, counsellorId: b.counsellorId }, orderBy: { createdAt: "desc" }, include: { accessLogs: { orderBy: { viewedAt: "desc" }, take: 5 } } });
  const parent = b.followUpOfId ? await prisma.booking.findUnique({ where: { id: b.followUpOfId } }) : null;
  const end = new Date(b.startsAt.getTime() + b.minutes * 60_000);
  const started = Boolean(b.callStartedAt);
  // The user only gets the room once the counsellor has opened the call; the counsellor always sees it.
  const link = isCounsellor || started ? meetUrl(b.meetLink) : null;
  const stage = callWindow(b.startsAt, b.minutes, now());
  // The counsellor sees which Google account will create the Meet (theirs, or LifeLedger's own).
  const host = isCounsellor ? await meetHost(b.counsellor.userId, b.userId) : null;
  return {
    ...summary(b),
    role: isCounsellor ? "COUNSELLOR" : "USER",
    startsAt: b.startsAt.toISOString(),
    timeline: (b.events as Event[]).map((e) => ({ step: e.step, at: when.format(new Date(e.at)), detail: e.detail ?? null })),
    meetLink: link,
    meeting: link || b.calendarEventId ? { link, ended: end <= now(), inCalendars: Boolean(b.calendarEventId) } : null,
    call: {
      stage, // early · open · ended
      opensAt: when.format(new Date(b.startsAt.getTime() - CALL_OPENS_MIN * 60_000)),
      started,
      startedAt: b.callStartedAt ? when.format(b.callStartedAt) : null,
      hostedByCounsellor: Boolean(b.meetHostId) && b.meetHostId === b.counsellor.userId,
      host: !host ? null : host.userId === user.id ? "YOU" : host.user.role === "ADMIN" ? "LIFELEDGER" : "USER",
      hostAccount: host?.accountEmail ?? null,
    },
    payment: paid ? paymentDto(paid) : b.payments[0] ? paymentDto(b.payments[0]) : null,
    actionPlan: { done, total: b.tasks.length, percent: b.tasks.length ? Math.round((done / b.tasks.length) * 100) : 0, tasks: b.tasks.map(taskDto) },
    review: b.rating ? { rating: b.rating, review: b.review } : null,
    followUpOf: parent ? { id: parent.id, when: slotLabel(parent.startsAt) } : null,
    followUps: b.followUps.map((f) => ({ id: f.id, when: `${slotLabel(f.startsAt)} · ${f.minutes} min`, feeText: formatBDT(f.fee), note: f.note, status: f.status, statusLabel: LABEL[f.status] })),
    grant: grant ? grantDto(grant) : null,
    privateNotes: isCounsellor ? b.privateNotes ?? "" : undefined,
    can: {
      pay: !isCounsellor && b.status === "AWAITING_PAYMENT",
      cancel: ["PENDING", "AWAITING_PAYMENT", "CONFIRMED"].includes(b.status),
      // Only the counsellor opens the call; the user's Join appears once they have (and only during the session).
      startCall: isCounsellor && b.status === "CONFIRMED" && stage === "open" && !started,
      join: b.status === "CONFIRMED" && stage === "open" && started && Boolean(link),
      complete: isCounsellor && b.status === "CONFIRMED" && b.startsAt <= now(),
      review: !isCounsellor && b.status === "COMPLETED" && !b.rating,
      share: !isCounsellor && ["AWAITING_PAYMENT", "CONFIRMED", "COMPLETED"].includes(b.status),
      plan: isCounsellor && ["CONFIRMED", "COMPLETED"].includes(b.status),
      followUp: isCounsellor && b.status === "COMPLETED",
    },
  };
}

/**
 * Counsellor answers a request: accept (→ awaiting payment), decline (slot opens again)
 * or propose a new time (that slot is held; the booking stays Pending until the user answers).
 */
export async function respond(user: TokenUser, id: string, input: { action: "ACCEPT" | "DECLINE" | "PROPOSE"; message?: string; slotId?: string }) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the booked counsellor can accept, decline or propose a time");
  if (b.proposedSlotId) throw new ApiError(409, "You already proposed a new time — wait for the user's answer");
  if (input.action === "ACCEPT") return summary(await move(b, "AWAITING_PAYMENT", "Accepted", {}, input.message));
  if (input.action === "DECLINE") {
    const updated = await move(b, "DECLINED", "Declined", {}, input.message);
    await freeSlot(b.slotId);
    return summary(updated);
  }
  // PROPOSE: claim one of the counsellor's own open slots for this user.
  if (b.status !== "PENDING") throw new ApiError(409, "You can only propose a new time on a pending request");
  if (!input.slotId) throw new ApiError(400, "Choose the new slot to propose");
  const slot = await claimOwnSlot(b.counsellorId, input.slotId);
  const events = [...(b.events as Event[]), { step: "New time proposed", at: now().toISOString(), detail: `${slotLabel(slot.startsAt)}${input.message ? ` · ${input.message}` : ""}` }];
  const updated = await prisma.booking.update({ where: { id: b.id }, data: { proposedSlotId: slot.id, events }, include: { counsellor: true } });
  return { ...summary(updated), proposal: { slotId: slot.id, when: slotLabel(slot.startsAt) } };
}

/** Atomically claim one of the counsellor's own future open slots. */
async function claimOwnSlot(counsellorId: string, slotId: string) {
  const slot = await prisma.counsellorSlot.findFirst({ where: { id: slotId, counsellorId } });
  if (!slot || slot.startsAt <= now()) throw new ApiError(400, "Pick one of your future open slots");
  const claimed = await prisma.counsellorSlot.updateMany({ where: { id: slot.id, status: "OPEN" }, data: { status: "BOOKED" } });
  if (claimed.count === 0) throw new ApiError(409, "That slot is no longer open");
  return slot;
}

/** User answers a proposed time: accept → the booking moves to it (awaiting payment); decline → cancelled, both slots freed. */
export async function answerProposal(user: TokenUser, id: string, accept: boolean) {
  const { b, isUser } = await access(user, id);
  if (!isUser) throw new ApiError(403, "Only the user who booked can answer");
  if (!b.proposedSlotId) throw new ApiError(409, "There is no proposed time to answer");
  const slot = await prisma.counsellorSlot.findUniqueOrThrow({ where: { id: b.proposedSlotId } });
  if (!accept) {
    const updated = await move(b, "CANCELLED", "Proposed time declined", { proposedSlotId: null });
    await freeSlot(b.slotId);
    await freeSlot(slot.id);
    return summary(updated);
  }
  const oldSlot = b.slotId;
  const updated = await move(b, "AWAITING_PAYMENT", "New time accepted", { slotId: slot.id, startsAt: slot.startsAt, proposedSlotId: null }, slotLabel(slot.startsAt));
  await freeSlot(oldSlot);
  return summary(updated);
}

/** Counsellor marks a confirmed session as held (after it starts); the user can then rate it. */
export async function complete(user: TokenUser, id: string) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor can complete a session");
  if (b.startsAt > now()) throw new ApiError(409, "The session hasn't started yet");
  return summary(await move(b, "COMPLETED", "Completed"));
}

// ── SSLCommerz payment ──

/** The platform commission the admin has set (percent of each fee). */
export async function commissionPct() {
  const row = await prisma.platformSetting.findUnique({ where: { key: COMMISSION_KEY } });
  return row ? Number(row.value) : 10;
}

/** Start the SSLCommerz payment: a Payment row is created and the gateway URL returned. */
export async function pay(user: TokenUser, id: string, method: string) {
  const { b, isUser } = await access(user, id);
  if (!isUser) throw new ApiError(403, "Only the user who booked can pay");
  if (b.status !== "AWAITING_PAYMENT") throw new ApiError(409, `Payment opens after the counsellor accepts (now: ${LABEL[b.status]})`);
  const tranId = tranIdFor(b.id, now());
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const session = await initPayment({ tranId, amountTaka: toTaka(b.fee), productName: `Consultation: ${b.topic}`, customerName: me.name, customerEmail: me.email });
  await prisma.payment.create({ data: { userId: user.id, bookingId: b.id, tranId, amount: b.fee, method, commissionPct: await commissionPct() } });
  return { bookingId: b.id, tranId, amountText: formatBDT(b.fee), method, mode: paymentMode(), gatewayUrl: session.gatewayUrl };
}

/**
 * IPN (and the browser's return) from SSLCommerz. We never trust the message alone: the
 * validation API must confirm the val_id belongs to this transaction (and, in the sandbox, the amount).
 * Safe to call twice — a payment that is already validated is not processed again.
 */
export async function ipn(input: { tran_id: string; val_id?: string; status: string }) {
  const p = await prisma.payment.findUnique({ where: { tranId: input.tran_id }, include: { booking: { include: { user: { select: { email: true } }, counsellor: { include: { user: { select: { email: true } } } } } } } });
  if (!p) throw notFound("Payment");
  const b = p.booking;
  if (p.status === "VALID" || p.status === "REFUNDED") return { bookingId: b.id, status: b.status, statusLabel: LABEL[b.status], message: "Already processed" };

  if (input.status !== "VALID" || !input.val_id) {
    await prisma.payment.update({ where: { id: p.id }, data: { status: "FAILED" } });
    await prisma.booking.update({ where: { id: b.id }, data: { events: [...(b.events as Event[]), { step: "Payment not completed", at: now().toISOString(), detail: `SSLCommerz: ${input.status.toLowerCase()}` }] } });
    return { bookingId: b.id, status: b.status, statusLabel: LABEL[b.status], paid: false, message: `Payment ${input.status.toLowerCase()} — you can try again` };
  }

  const check = await validatePayment(input.val_id);
  const amountOk = check.amount === null || Math.abs(check.amount - toTaka(p.amount)) < 0.01;
  if (!check.valid || check.tranId !== p.tranId || !amountOk) {
    await prisma.payment.update({ where: { id: p.id }, data: { status: "FAILED" } });
    throw new ApiError(400, "SSLCommerz validation failed — the booking was not confirmed");
  }
  await prisma.payment.update({ where: { id: p.id }, data: { status: "VALID", valId: input.val_id, bankTranId: check.bankTranId, cardType: check.cardType, validatedAt: now() } });

  // Paid → schedule the session with a real Google Meet link in both calendars.
  const { host, meet } = await scheduleMeet(b);
  const confirmed = await move(
    b, "CONFIRMED", `Paid ${formatBDT(p.amount)}`, { meetLink: meet.meetLink, calendarEventId: meet.eventId, meetHostId: host?.userId ?? null }, `${METHOD[p.method]} via SSLCommerz · validated`,
    [{ step: "Confirmed", at: now().toISOString(), detail: meet.meetLink ? "Meet link + both calendars" : "Both calendars · the counsellor opens the call" }],
  );
  return { bookingId: confirmed.id, status: confirmed.status, statusLabel: LABEL[confirmed.status], paid: true, validated: true, cardType: check.cardType, meetLink: confirmed.meetLink, calendarEventId: meet.eventId };
}

/**
 * Whose Google Calendar creates a session's Meet room, in this order:
 * the counsellor's own (they host and admit the user) → LifeLedger's own account, connected once by an
 * admin on /admin (so every session gets a real link with no setup by counsellors) → the user's.
 */
async function meetHost(counsellorUserId: string | null, userId: string) {
  const links = await prisma.calendarLink.findMany({
    where: { mode: "google", OR: [{ userId: { in: [counsellorUserId ?? "", userId] } }, { user: { role: "ADMIN" } }] },
    include: { user: { select: { role: true, email: true } } },
  });
  return links.find((l) => l.userId === counsellorUserId) ?? links.find((l) => l.user.role === "ADMIN") ?? links.find((l) => l.userId === userId) ?? null;
}

/**
 * Put the session in both people's calendars with a real Google Meet room (Calendar API conference data).
 * Everyone who is not the host is invited by email. If no Google account is connected, or Google fails,
 * the payment still confirms: the event goes in our own calendar table with no link, and the room is
 * made when the counsellor starts the call. A made-up Meet link is never shown.
 */
async function scheduleMeet(b: Booking & { counsellor: Counsellor }) {
  const host = await meetHost(b.counsellor.userId, b.userId);
  const people = await prisma.user.findMany({ where: { id: { in: [b.counsellor.userId ?? "", b.userId] } }, select: { id: true, email: true } });
  const ev = {
    title: `LifeLedger session · ${b.counsellor.name} · ${b.topic}`, startsAt: b.startsAt, minutes: b.minutes,
    userIds: [b.counsellor.userId, b.userId].filter((id): id is string => Boolean(id)),
    guestEmails: people.filter((u) => u.id !== host?.userId).map((u) => u.email),
  };
  try {
    return { host, meet: await createMeeting(host, ev) };
  } catch (err) {
    console.error("Google Meet could not be created at payment; the counsellor will create it at Start call:", err);
    return { host: null, meet: await createMeeting(null, ev) };
  }
}

/**
 * Only the booked counsellor starts the call, only for a paid (Confirmed) session and only from 15 minutes
 * before it until its time is over. There is one Meet room per session: starting again returns the same
 * room, so nobody can create a stream of calls. The user cannot start anything — their Join appears after this.
 * If the session has no real Meet yet, it is created now through Google (counsellor's or LifeLedger's account);
 * only when no Google account is connected at all does the counsellor paste a room from meet.google.com/new.
 */
export async function startCall(user: TokenUser, id: string, input: { meetLink?: string }) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor can start the call");
  if (b.status !== "CONFIRMED") throw new ApiError(409, "The call opens once the session is paid and confirmed");
  const stage = callWindow(b.startsAt, b.minutes, now());
  if (stage === "early") throw new ApiError(409, `The call opens ${CALL_OPENS_MIN} minutes before the session (${slotLabel(b.startsAt)})`);
  if (stage === "ended") throw new ApiError(409, "This session's time is over");
  if (b.callStartedAt && b.meetLink) return { bookingId: b.id, meetLink: meetUrl(b.meetLink), startedAt: when.format(b.callStartedAt), alreadyStarted: true };

  let link = meetUrl(b.meetLink);
  let eventId = b.calendarEventId;
  let hostId = b.meetHostId;
  let how = "Meet created at payment";
  if (!link) {
    const host = input.meetLink ? null : await meetHost(b.counsellor.userId, b.userId); // a pasted room wins
    if (host) {
      // Replace the link-less calendar entries with a real Google event + Meet room.
      const people = await prisma.user.findMany({ where: { id: { in: [user.id, b.userId] } }, select: { id: true, email: true } });
      const meet = await createMeeting(host, {
        title: `LifeLedger session · ${b.counsellor.name} · ${b.topic}`, startsAt: b.startsAt, minutes: b.minutes,
        userIds: [user.id, b.userId], guestEmails: people.filter((u) => u.id !== host.userId).map((u) => u.email),
      }).catch((err: Error) => {
        throw new ApiError(502, `Google couldn't create the Meet (${err.message}). Reconnect Google, or paste a room from meet.google.com/new`);
      });
      if (eventId) await removeMeeting(null, eventId); // drop the link-less calendar entries
      link = meetUrl(meet.meetLink);
      eventId = meet.eventId;
      hostId = host.userId;
      how = host.userId === user.id ? "Meet created in your Google Calendar" : "Meet created by LifeLedger's Google account";
    } else {
      link = meetUrl(input.meetLink);
      if (!link) throw new ApiError(400, "No Google account is connected — open Google Meet and paste the room link (meet.google.com/abc-defg-hij)");
      how = "Meet room shared by the counsellor";
    }
  }
  if (!link) throw new ApiError(502, "Google did not return a Meet link — try again");
  const events = [...(b.events as Event[]), { step: "Call started", at: now().toISOString(), detail: how }];
  // updateMany with callStartedAt: null makes a double click (two requests at once) start the call only once.
  const done = await prisma.booking.updateMany({ where: { id: b.id, callStartedAt: null }, data: { meetLink: link, calendarEventId: eventId, meetHostId: hostId, callStartedAt: now(), events } });
  if (done.count === 0) return startCall(user, id, {}); // the other request won — return its room
  return { bookingId: b.id, meetLink: link, startedAt: when.format(now()), alreadyStarted: false };
}

/** Admin: is LifeLedger's own Google account connected (it creates every session's Meet room)? */
export async function platformMeet(adminId: string) {
  const link = await prisma.calendarLink.findUnique({ where: { userId: adminId } });
  const google = link?.mode === "google";
  const ready = await prisma.booking.count({ where: { status: "CONFIRMED", meetLink: { not: null } } });
  return { connected: google, account: google ? link.accountEmail : null, sessionsWithLink: ready };
}

/** Which booking a transaction belongs to (the browser return redirects there, paid or not). */
export async function bookingIdForTran(tranId: string) {
  return (await prisma.payment.findUnique({ where: { tranId }, select: { bookingId: true } }))?.bookingId ?? null;
}

/** For the mock gateway page: what is being paid (nothing secret). */
export async function checkoutInfo(tranId: string) {
  const p = await prisma.payment.findUnique({ where: { tranId }, include: { booking: { include: { counsellor: true } } } });
  if (!p) return null;
  return { tranId, amountText: formatBDT(p.amount), method: p.method, status: p.status, item: `${p.booking.topic} · ${p.booking.counsellor.name} · ${slotLabel(p.booking.startsAt)}` };
}

/** Cancel: a full refund at least 12 hours before (through the SSLCommerz refund API), otherwise none. */
export async function cancel(user: TokenUser, id: string, reason?: string) {
  const { b, isCounsellor } = await access(user, id);
  if (!canMove(b.status as Status, "CANCELLED")) throw new ApiError(409, `A ${LABEL[b.status].toLowerCase()} booking can't be cancelled`);
  const paid = b.payments.find((p) => p.status === "VALID") ?? null;
  const refund = refundFor(Boolean(paid), b.fee, b.startsAt, now(), isCounsellor);
  let refundNote = "";
  if (paid && refund > 0n) {
    const r = await refundPayment({ bankTranId: paid.bankTranId ?? paid.tranId, amountTaka: toTaka(refund), remarks: reason ?? "Session cancelled" });
    if (!r.ok) throw new ApiError(502, `SSLCommerz refund failed: ${r.message}`);
    await prisma.payment.update({ where: { id: paid.id }, data: { status: "REFUNDED", refundAmount: refund, refundRefId: r.refundRefId, refundedAt: now() } });
    refundNote = ` · refund ${formatBDT(refund)} (ref ${r.refundRefId})`;
  }
  if (b.calendarEventId) await removeMeeting(b.meetHostId ? await prisma.calendarLink.findUnique({ where: { userId: b.meetHostId } }) : null, b.calendarEventId);
  const updated = await move(b, "CANCELLED", isCounsellor ? "Cancelled by the counsellor" : "Cancelled", { proposedSlotId: null, calendarEventId: null }, `${reason ?? ""}${refundNote}`.replace(/^ · /, "") || undefined);
  await freeSlot(b.slotId);
  await freeSlot(b.proposedSlotId);
  const hours = Math.round((b.startsAt.getTime() - now().getTime()) / 3_600_000);
  const rule = !paid ? "nothing was paid" : refund > 0n ? (isCounsellor ? "the counsellor cancelled — full refund" : "full refund") : "no refund (less than 12 hours before)";
  return { ...summary(updated), refundText: formatBDT(refund), rule: `Cancelled ${hours} hours before the session — ${rule}` };
}

/** The receipt of a payment (the user who paid, or the session's counsellor). */
export async function receipt(user: TokenUser, tranId: string) {
  const p = await prisma.payment.findUnique({ where: { tranId }, include: { user: { select: { name: true, email: true } }, booking: { include: { counsellor: true } } } });
  if (!p) throw notFound("Receipt");
  const mine = p.userId === user.id || (user.role === "COUNSELLOR" && p.booking.counsellor.userId === user.id);
  if (!mine) throw notFound("Receipt");
  if (p.status !== "VALID" && p.status !== "REFUNDED") throw new ApiError(409, "There is no receipt for an unfinished payment");
  return {
    receiptNo: `LL-R-${p.tranId.slice(-8)}`, issued: p.validatedAt ? when.format(p.validatedAt) : "",
    paidBy: p.user.name, email: p.user.email,
    counsellor: p.booking.counsellor.name, credential: p.booking.counsellor.credential,
    session: `${p.booking.topic} · ${slotLabel(p.booking.startsAt)} · ${p.booking.minutes} min · Google Meet`,
    method: `${METHOD[p.method]} via SSLCommerz${p.cardType ? ` (${p.cardType})` : ""}`,
    tranId: p.tranId, valId: p.valId, amountText: formatBDT(p.amount),
    status: PAY_LABEL[p.status], refundText: p.refundAmount !== null ? formatBDT(p.refundAmount) : null, refundRefId: p.refundRefId,
    refundedAt: p.refundedAt ? when.format(p.refundedAt) : null,
    mode: paymentMode(),
  };
}

// ── Counsellor earnings and the admin's commission ──

/** Each paid fee minus the commission that applied when it was paid. */
export async function earningsFor(user: TokenUser) {
  const c = await prisma.counsellor.findFirst({ where: { userId: user.id } });
  if (!c) throw notFound("Counsellor profile");
  const rows = await prisma.payment.findMany({
    where: { booking: { counsellorId: c.id }, status: { in: ["VALID", "REFUNDED"] } },
    include: { booking: { include: { user: { select: { name: true } } } } },
    orderBy: { validatedAt: "desc" },
  });
  const t = earnings(rows.map((p) => ({ amount: p.amount, commissionPct: p.commissionPct, refunded: p.status === "REFUNDED" })));
  return {
    commissionPct: await commissionPct(),
    totals: { grossText: formatBDT(t.gross), commissionText: formatBDT(t.commission), netText: formatBDT(t.net), refundedText: formatBDT(t.refunded), sessions: t.sessions },
    rows: rows.map((p) => {
      const s = feeSplit(p.amount, p.commissionPct);
      const refunded = p.status === "REFUNDED";
      return {
        tranId: p.tranId, bookingId: p.bookingId, date: p.validatedAt ? fmtDay(dhakaDay(p.validatedAt)) : "", user: p.booking.user.name.split(" ")[0],
        topic: p.booking.topic, session: slotLabel(p.booking.startsAt), method: METHOD[p.method],
        feeText: formatBDT(p.amount), commissionText: `${formatBDT(refunded ? 0n : s.commission)} · ${p.commissionPct}%`, netText: formatBDT(refunded ? 0n : s.net),
        status: refunded ? "Refunded" : "Paid",
      };
    }),
  };
}

export async function setCommission(pct: number) {
  await prisma.platformSetting.upsert({ where: { key: COMMISSION_KEY }, create: { key: COMMISSION_KEY, value: String(pct) }, update: { value: String(pct) } });
  return { commissionPct: pct, note: "Applies to payments made from now on; earlier payments keep their rate." };
}

// ── Action plan, private notes and follow-ups ──

/** Counsellor adds a task to the action plan. */
export async function addTask(user: TokenUser, id: string, input: { title: string; dueOn: string }) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor writes the action plan");
  if (!["CONFIRMED", "COMPLETED"].includes(b.status)) throw new ApiError(409, "The action plan opens once the session is confirmed");
  const t = await prisma.actionTask.create({ data: { bookingId: b.id, title: input.title, dueOn: parseYmd(input.dueOn), sortOrder: b.tasks.length + 1, progressLabel: "Not started" } });
  return taskDto(t);
}

/** Counsellor removes a task from the plan. */
export async function deleteTask(user: TokenUser, taskId: string) {
  const t = await prisma.actionTask.findUnique({ where: { id: taskId } });
  if (!t) throw notFound("Task");
  const { isCounsellor } = await access(user, t.bookingId);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor can remove a task");
  await prisma.actionTask.delete({ where: { id: taskId } });
  return { deleted: taskId, title: t.title };
}

/** User updates progress on a task (done = 100%). */
export async function updateTask(user: TokenUser, taskId: string, patch: { progress?: number; progressLabel?: string; done?: boolean }) {
  const t = await prisma.actionTask.findUnique({ where: { id: taskId } });
  if (!t) throw notFound("Task");
  const { b, isUser } = await access(user, t.bookingId);
  if (!isUser) throw new ApiError(403, "Only the user updates their own plan");
  const updated = await prisma.actionTask.update({
    where: { id: taskId },
    data: {
      progress: patch.done ? 100 : patch.done === false ? 0 : patch.progress,
      progressLabel: patch.done ? "Done" : patch.done === false ? "Not started" : patch.progressLabel,
      doneOn: patch.done === undefined ? (patch.progress === 100 ? today() : undefined) : patch.done ? today() : null,
    },
  });
  const all = await prisma.actionTask.findMany({ where: { bookingId: b.id } });
  return { ...taskDto(updated), plan: `${all.filter((x) => x.doneOn).length} of ${all.length} done` };
}

/** The counsellor's private notes (never shown to the user). */
export async function saveNotes(user: TokenUser, id: string, privateNotes: string) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor keeps private notes");
  await prisma.booking.update({ where: { id: b.id }, data: { privateNotes } });
  return { id: b.id, saved: true };
}

/** After a completed session the counsellor proposes a paid follow-up in one of their open slots. */
export async function proposeFollowUp(user: TokenUser, id: string, input: { slotId: string; minutes?: number; fee?: Paisa; note?: string }) {
  const { b, isCounsellor } = await access(user, id);
  if (!isCounsellor) throw new ApiError(403, "Only the counsellor can propose a follow-up");
  if (b.status !== "COMPLETED") throw new ApiError(409, "Propose a follow-up after the session is completed");
  const slot = await claimOwnSlot(b.counsellorId, input.slotId);
  const f = await prisma.booking.create({
    data: {
      userId: b.userId, counsellorId: b.counsellorId, slotId: slot.id, followUpOfId: b.id, startsAt: slot.startsAt,
      minutes: input.minutes ?? b.counsellor.minutes, topic: b.topic, note: input.note, fee: input.fee ?? b.counsellor.fee,
      status: "AWAITING_PAYMENT", events: [{ step: "Follow-up proposed", at: now().toISOString(), detail: input.note }],
    },
    include: { counsellor: true },
  });
  return { ...summary(f), message: `Follow-up proposed for ${slotLabel(f.startsAt)} — the user pays ${formatBDT(f.fee)} to confirm it.` };
}

/** The user's open action plan for the dashboard (latest session that has tasks). */
export async function dashboardPlan(userId: string) {
  const b = await prisma.booking.findFirst({
    where: { userId, tasks: { some: {} } }, orderBy: { startsAt: "desc" },
    include: { counsellor: true, tasks: { orderBy: { sortOrder: "asc" } } },
  });
  if (!b) return null;
  const done = b.tasks.filter((t) => t.doneOn).length;
  return { bookingId: b.id, counsellor: b.counsellor.name, done, total: b.tasks.length, percent: Math.round((done / b.tasks.length) * 100), tasks: b.tasks.map(taskDto) };
}

/** 1–5 stars after a completed session; the counsellor's average is recalculated. */
export async function review(user: TokenUser, id: string, rating: number, text?: string) {
  const { b, isUser } = await access(user, id);
  if (!isUser) throw new ApiError(403, "Only the user can review");
  if (b.status !== "COMPLETED") throw new ApiError(409, "You can review once the session is completed");
  if (b.rating) throw new ApiError(409, "This session is already reviewed");
  const avg = newAverage(b.counsellor.ratingX10, b.counsellor.reviews, rating);
  const [, c] = await prisma.$transaction([
    prisma.booking.update({ where: { id }, data: { rating, review: text } }),
    prisma.counsellor.update({ where: { id: b.counsellorId }, data: { ratingX10: avg, reviews: { increment: 1 } } }),
  ]);
  return { bookingId: id, rating, counsellor: c.name, newAverage: (c.ratingX10 / 10).toFixed(1), reviews: c.reviews };
}

// ── ShareGrant: time-boxed, read-only consent for the counsellor ──

const scopesOf = (g: ShareGrant) => SECTIONS.filter((s) => g[s]);
const isActive = (g: ShareGrant) => !g.revokedAt && g.expiresAt > now();

function grantDto(g: ShareGrant & { accessLogs?: { viewedAt: Date; sections: string[] }[] }) {
  return {
    id: g.id,
    active: isActive(g),
    daysLeft: isActive(g) ? Math.max(0, daysBetween(today(), dhakaDay(g.expiresAt))) : 0,
    expires: fmtDay(dhakaDay(g.expiresAt)),
    revoked: Boolean(g.revokedAt),
    scopes: Object.fromEntries(SECTIONS.map((s) => [s, g[s]])) as Record<Section, boolean>,
    sections: SECTIONS.map((s) => ({ key: s, label: SECTION_LABEL[s], on: g[s] })),
    views: g.views,
    lastViewed: g.lastViewedAt ? when.format(g.lastViewedAt) : null,
    log: (g.accessLogs ?? []).map((l) => ({ at: when.format(l.viewedAt), sections: l.sections.map((s) => SECTION_LABEL[s as Section] ?? s).join(", ") })),
  };
}

/** The user chooses which parts of their finances the counsellor may see, and for how many days. */
export async function shareWithCounsellor(userId: string, bookingId: string, input: { sections: Section[]; days: number }) {
  const b = await prisma.booking.findFirst({ where: { id: bookingId, userId } });
  if (!b) throw notFound("Booking");
  if (!["AWAITING_PAYMENT", "CONFIRMED", "COMPLETED"].includes(b.status)) throw new ApiError(409, "Share with a counsellor once they accept the booking");
  const scopes = Object.fromEntries(SECTIONS.map((s) => [s, input.sections.includes(s)])) as Record<Section, boolean>;
  const expiresAt = addDays(now(), input.days);
  const existing = await prisma.shareGrant.findFirst({ where: { userId, counsellorId: b.counsellorId, revokedAt: null, expiresAt: { gt: now() } } });
  const g = existing
    ? await prisma.shareGrant.update({ where: { id: existing.id }, data: { ...scopes, expiresAt, bookingId } })
    : await prisma.shareGrant.create({ data: { userId, counsellorId: b.counsellorId, bookingId, expiresAt, ...scopes } });
  return grantDto(g);
}

export async function updateShare(userId: string, id: string, patch: { cashflow?: boolean; budget?: boolean; debts?: boolean; emergencyFund?: boolean; simulations?: boolean; extendDays?: number; revoke?: true }) {
  const g = await prisma.shareGrant.findFirst({ where: { id, userId } });
  if (!g) throw notFound("Share grant");
  if (g.revokedAt) throw new ApiError(409, "Access was revoked — share again from the session to give new access");
  const { extendDays, revoke, ...scopes } = patch;
  const updated = await prisma.shareGrant.update({
    where: { id },
    data: { ...scopes, expiresAt: extendDays ? addDays(g.expiresAt > now() ? g.expiresAt : now(), extendDays) : undefined, revokedAt: revoke ? now() : undefined },
    include: { accessLogs: { orderBy: { viewedAt: "desc" }, take: 5 } },
  });
  return grantDto(updated);
}

/**
 * For the policy layer: the grant, only if it belongs to this counsellor and is still active.
 * Expired or revoked access is refused (403) — the counsellor never sees anything outside the grant.
 */
export async function grantForCounsellor(user: TokenUser, grantId: string) {
  const g = await prisma.shareGrant.findUnique({ where: { id: grantId }, include: { counsellor: true, user: { select: { name: true } } } });
  if (!g || g.counsellor.userId !== user.id) throw notFound("Shared summary");
  if (g.revokedAt) throw new ApiError(403, "The user revoked this access");
  if (g.expiresAt <= now()) throw new ApiError(403, `This access expired on ${fmtDay(dhakaDay(g.expiresAt))}`);
  return { id: g.id, userId: g.userId, userName: g.user.name, counsellorId: g.counsellorId, sections: scopesOf(g), expires: fmtDay(dhakaDay(g.expiresAt)) };
}

/** Every view of a shared summary is logged. */
export async function logAccess(grantId: string, counsellorId: string, sections: Section[]) {
  await prisma.$transaction([
    prisma.accessLog.create({ data: { grantId, counsellorId, sections } }),
    prisma.shareGrant.update({ where: { id: grantId }, data: { views: { increment: 1 }, lastViewedAt: now() } }),
  ]);
}

/** The session the Sessions page opens by default: the next confirmed/awaiting one, else the latest. */
export async function defaultSessionId(userId: string) {
  const next = await prisma.booking.findFirst({ where: { userId, status: { in: ["AWAITING_PAYMENT", "CONFIRMED"] }, startsAt: { gt: now() } }, orderBy: { startsAt: "asc" } });
  const completed = await prisma.booking.findFirst({ where: { userId, status: "COMPLETED" }, orderBy: { startsAt: "desc" } });
  const any = await prisma.booking.findFirst({ where: { userId }, orderBy: { startsAt: "desc" } });
  return (completed && next?.followUpOfId === completed.id ? completed : next ?? completed ?? any)?.id ?? null;
}
