// Bills service: recurring bills, the payment calendar, the bill-to-balance check,
// big-event countdowns and Google Calendar sync. Paying a bill goes through the tracker.
import type { BigEvent, CalendarLink } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, sumPaisa, toTaka } from "@/server/core/money";
import { addDays, addMonths, daysInMonth, fmtDay, fmtMonth, monthKey, monthRange, now, parseYmd, today, ymd } from "@/server/core/time";
import { readSignedToken, signToken } from "@/server/core/token";
import { calendarFor, calendarMode, exchangeGoogleCode, googleAuthUrl } from "@/server/infra/calendar";
import { prisma } from "@/server/infra/db";
import * as tracker from "@/server/modules/tracker/service";
import * as repo from "./repo";
import type { BillWithRelations } from "./repo";
import { balanceCheck as checkBalance, dueDatesBetween, matchesPayment, dueLabel, eventPlan, firstDueOnOrAfter, occurrenceStatus, recurrenceRule, type OccurrenceStatus } from "./rules";
import type { CreateBillInput, CreateEventInput, PayBillInput, UpdateBillInput, UpdateEventInput } from "./schemas";

const FREQ_LABEL = { MONTHLY: "Monthly", QUARTERLY: "Quarterly", YEARLY: "Yearly" } as const;

type Occurrence = { bill: BillWithRelations; dueOn: Date; status: OccurrenceStatus };

/**
 * Every occurrence of these bills in [from, to) with its paid / due / overdue status.
 * Paid = paid with "Pay" (a BillPayment) or recorded straight in Transactions (e.g. rent added there): see matchesPayment.
 */
async function occurrences(bills: BillWithRelations[], from: Date, to: Date): Promise<Occurrence[]> {
  if (bills.length === 0) return [];
  const [payments, spent] = await Promise.all([
    repo.findPayments(bills.map((b) => b.id), addDays(from, -31), addDays(to, 31)),
    tracker.expensesIn(bills[0].userId, [...new Set(bills.map((b) => b.categoryId))], addDays(from, -20), addDays(to, 10)),
  ]);
  const paid = new Set(payments.map((p) => `${p.billId}|${ymd(p.dueOn)}`));
  const used = new Set(payments.map((p) => p.transactionId)); // transactions that already paid a bill
  const t = today();
  return bills
    .flatMap((bill) =>
      dueDatesBetween(bill, from, to).map((dueOn) => {
        let isPaid = paid.has(`${bill.id}|${ymd(dueOn)}`);
        if (!isPaid) {
          const tx = spent.find((x) => matchesPayment(bill, dueOn, x, used));
          if (tx) { used.add(tx.id); isPaid = true; }
        }
        return { bill, dueOn, status: occurrenceStatus(dueOn, isPaid, t) };
      }),
    )
    .sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

function toBillDto(bill: BillWithRelations, next?: Occurrence) {
  return {
    id: bill.id,
    name: bill.name,
    shortName: bill.shortName ?? bill.name,
    amount: toTaka(bill.amount),
    amountText: formatBDT(bill.amount),
    frequency: bill.frequency,
    dueDay: bill.dueDay,
    startOn: ymd(bill.startOn),
    note: bill.note,
    wallet: bill.wallet,
    category: bill.category,
    active: bill.active,
    calendarEventId: bill.calendarEventId,
    nextDue: next ? { dueOn: ymd(next.dueOn), label: fmtDay(next.dueOn), status: next.status } : null,
  };
}

function toOccurrenceDto(o: Occurrence) {
  const { bill } = o;
  const urgent = dueLabel(o.dueOn, today(), o.status);
  // Loan installments say "synced" because they are the ones that also live in Google Calendar.
  const synced = bill.category.bucket === "DEBT" && bill.calendarEventId ? " · synced" : "";
  const fallback = bill.note ? `${bill.note}${synced}` : `${FREQ_LABEL[bill.frequency]} · ${bill.wallet.name}`;
  return {
    billId: bill.id,
    name: bill.name,
    shortName: bill.shortName ?? bill.name,
    dueOn: ymd(o.dueOn),
    tile: { month: fmtDay(o.dueOn).split(" ")[1].toUpperCase(), day: String(o.dueOn.getUTCDate()).padStart(2, "0") },
    amount: toTaka(bill.amount),
    amountText: formatBDT(bill.amount),
    status: o.status,
    label: urgent ?? fallback,
    urgent: urgent !== null && o.status !== "PAID",
  };
}

// ── Bills CRUD ──

export async function listBills(userId: string) {
  const bills = await repo.findBills(userId);
  const t = today();
  const occ = await occurrences(bills, addMonths(t, -3, 1), addMonths(t, 13, 1));
  return bills.map((bill) => toBillDto(bill, occ.find((o) => o.bill.id === bill.id && o.status !== "PAID")));
}

async function checkRefs(userId: string, walletId?: string, categoryId?: string) {
  if (walletId) {
    const wallets = await tracker.listWallets(userId);
    if (!wallets.wallets.some((w) => w.id === walletId)) throw notFound("Wallet");
  }
  if (categoryId) {
    const category = (await tracker.listCategories()).find((c) => c.id === categoryId);
    if (!category) throw notFound("Category");
    if (category.kind !== "EXPENSE") throw new ApiError(400, "A bill needs an expense category");
  }
}

export async function createBill(userId: string, input: CreateBillInput) {
  await checkRefs(userId, input.walletId, input.categoryId);
  const created = await prisma.bill.create({
    data: {
      userId,
      name: input.name,
      shortName: input.shortName,
      amount: input.amount,
      frequency: input.frequency,
      dueDay: input.dueDay,
      walletId: input.walletId,
      categoryId: input.categoryId,
      note: input.note,
      startOn: input.startOn ? parseYmd(input.startOn) : firstDueOnOrAfter(input.dueDay, today()),
    },
    include: repo.billInclude,
  });
  const calendar = await syncOneBill(userId, created.id);
  return { bill: toBillDto((await repo.findBill(userId, created.id))!), calendar };
}

export async function updateBill(userId: string, id: string, patch: UpdateBillInput) {
  if (!(await repo.findBill(userId, id))) throw notFound("Bill");
  await checkRefs(userId, patch.walletId, patch.categoryId);
  await prisma.bill.update({
    where: { id },
    data: { ...patch, startOn: patch.startOn ? parseYmd(patch.startOn) : undefined },
  });
  // Editing a bill updates its calendar event through the stored event id.
  const calendar = await syncOneBill(userId, id);
  return { bill: toBillDto((await repo.findBill(userId, id))!), calendar };
}

export async function deleteBill(userId: string, id: string) {
  const bill = await repo.findBill(userId, id);
  if (!bill) throw notFound("Bill");
  const link = await repo.findLink(userId);
  let calendarRemoved = false;
  if (link && bill.calendarEventId) {
    await calendarFor(link).remove(link, bill.calendarEventId);
    calendarRemoved = true;
  }
  // Past payments stay in the tracker as normal transactions; only the bill and its payment links go.
  await prisma.bill.delete({ where: { id } });
  return { deleted: id, name: bill.name, calendarEventRemoved: calendarRemoved };
}

// ── Paying a bill (records the expense in the tracker) ──

export async function payBill(userId: string, id: string, input: PayBillInput) {
  const bill = await repo.findBill(userId, id);
  if (!bill) throw notFound("Bill");
  if (!bill.active) throw new ApiError(400, `${bill.name} is paused`);

  let dueOn: Date;
  if (input.dueOn) {
    dueOn = parseYmd(input.dueOn);
    if (dueDatesBetween(bill, dueOn, addDays(dueOn, 1)).length === 0) throw new ApiError(400, `${bill.name} is not due on ${input.dueOn}`);
  } else {
    const next = (await occurrences([bill], bill.startOn, addMonths(today(), 2, 1))).find((o) => o.status !== "PAID");
    if (!next) throw new ApiError(409, `Nothing left to pay for ${bill.name}`);
    dueOn = next.dueOn;
  }
  if (await repo.findPayment(bill.id, dueOn)) throw new ApiError(409, `${bill.name} is already paid for ${fmtDay(dueOn)}`);

  const amount = input.amount ?? bill.amount;
  const recorded = await tracker.recordTransaction(
    userId,
    { type: "EXPENSE", amount, walletId: input.walletId ?? bill.walletId, description: bill.name, categoryId: bill.categoryId, date: input.paidOn, note: `Bill due ${fmtDay(dueOn)}` },
    {
      source: "BILL",
      recurring: true,
      learn: false,
      // Stored in the same DB transaction as the expense, so a bill can't be "paid" without its expense.
      afterCreate: async (db, tx) => {
        await db.billPayment.create({ data: { billId: bill.id, dueOn, paidAt: now(), amount, transactionId: tx.id } });
      },
    },
  );
  return {
    bill: { id: bill.id, name: bill.name },
    paid: { dueOn: ymd(dueOn), dueLabel: fmtDay(dueOn), amountText: formatBDT(amount) },
    transaction: recorded.transaction,
    wallet: recorded.wallet,
  };
}

// ── Calendar month, upcoming list and the balance check ──

export async function calendarMonth(userId: string, month = monthKey(today())) {
  const { start } = monthRange(month);
  const gridStart = addDays(start, -start.getUTCDay()); // weeks start on Sunday
  const weekCount = Math.ceil((start.getUTCDay() + daysInMonth(start.getUTCFullYear(), start.getUTCMonth())) / 7);
  const gridEnd = addDays(gridStart, weekCount * 7);
  const [occ, events] = await Promise.all([
    occurrences(await repo.findBills(userId, true), gridStart, gridEnd),
    repo.findEventsBetween(userId, gridStart, gridEnd),
  ]);
  const t = ymd(today());
  const weeks = Array.from({ length: weekCount }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(gridStart, w * 7 + d);
      const key = ymd(day);
      const items = [
        ...occ.filter((o) => ymd(o.dueOn) === key).map((o) => ({ kind: "bill" as const, id: o.bill.id, label: o.bill.shortName ?? o.bill.name, status: o.status, amountText: formatBDT(o.bill.amount) })),
        ...events.filter((e) => ymd(e.eventOn) === key).map((e) => ({ kind: "event" as const, id: e.id, label: e.shortName ?? e.name, status: "EVENT" as const, amountText: formatBDT(e.target) })),
      ];
      return { date: key, day: day.getUTCDate(), inMonth: monthKey(day) === month, isToday: key === t, items };
    }),
  );
  const inMonth = occ.filter((o) => monthKey(o.dueOn) === month);
  return {
    month,
    label: fmtMonth(start),
    prev: monthKey(addMonths(start, -1, 1)),
    next: monthKey(addMonths(start, 1, 1)),
    today: t,
    counts: {
      paid: inMonth.filter((o) => o.status === "PAID").length,
      due: inMonth.filter((o) => o.status === "DUE").length,
      overdue: inMonth.filter((o) => o.status === "OVERDUE").length,
      events: events.filter((e) => monthKey(e.eventOn) === month).length,
    },
    weeks,
  };
}

/** Unpaid bills from the oldest overdue one up to `days` days ahead. */
export async function upcoming(userId: string, days = 30) {
  const t = today();
  const occ = (await occurrences(await repo.findBills(userId, true), addMonths(t, -3, 1), addDays(t, days + 1))).filter((o) => o.status !== "PAID");
  const before = await tracker.nextIncomeDate(userId);
  const dueBefore = sumPaisa(occ.filter((o) => o.dueOn < before).map((o) => o.bill.amount));
  const total = sumPaisa(occ.map((o) => o.bill.amount));
  return {
    from: ymd(t),
    to: ymd(addDays(t, days)),
    count: occ.length,
    total: toTaka(total),
    totalText: formatBDT(total),
    dueBeforeNextIncome: { before: ymd(before), beforeLabel: fmtDay(before), total: toTaka(dueBefore), totalText: formatBDT(dueBefore) },
    items: occ.map(toOccurrenceDto),
  };
}

/** Warns when the bills due before the next income are more than all wallets hold. */
export async function balanceCheck(userId: string, beforeText?: string) {
  const before = beforeText ? parseYmd(beforeText) : await tracker.nextIncomeDate(userId);
  const t = today();
  const occ = (await occurrences(await repo.findBills(userId, true), addMonths(t, -3, 1), before)).filter((o) => o.status !== "PAID");
  const due = sumPaisa(occ.map((o) => o.bill.amount));
  const wallets = await tracker.walletTotal(userId);
  const check = checkBalance(due, wallets.total);
  return {
    before: ymd(before),
    beforeLabel: fmtDay(before),
    ok: check.ok,
    message: check.ok ? "Your wallets cover every bill before your next income" : "Bills before your next income exceed your balance",
    due: toTaka(due),
    dueText: formatBDT(due),
    available: toTaka(wallets.total),
    availableText: formatBDT(wallets.total),
    wallets: wallets.names,
    short: toTaka(check.short),
    shortText: formatBDT(check.short),
    suggestedMove: toTaka(check.suggestedMove),
    suggestedMoveText: formatBDT(check.suggestedMove),
    bills: occ.map(toOccurrenceDto),
  };
}

// ── Big-event countdown ──

function toEventDto(e: BigEvent) {
  const plan = eventPlan(e, today());
  return {
    id: e.id,
    name: e.name,
    shortName: e.shortName ?? e.name,
    details: e.details,
    eventOn: ymd(e.eventOn),
    eventLabel: new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(e.eventOn).replace(/^(\w+) /, "$1, "),
    target: toTaka(e.target),
    targetText: formatBDT(e.target),
    saved: toTaka(e.saved),
    savedText: formatBDT(e.saved),
    percent: plan.percent,
    daysLeft: plan.daysLeft,
    remainingText: formatBDT(plan.remaining),
    perWeekText: formatBDT(plan.perWeek),
    perMonthText: formatBDT(plan.perMonth),
    status: plan.status,
    behindByText: formatBDT(plan.behindBy),
    reminders: plan.reminders.map((r) => ({ days: r.days, on: ymd(r.on), onLabel: fmtDay(r.on), sent: r.sent })),
    inGoogleCalendar: Boolean(e.calendarEventId),
  };
}

export async function listEvents(userId: string) {
  return (await repo.findEvents(userId)).map(toEventDto);
}

export async function createEvent(userId: string, input: CreateEventInput) {
  const eventOn = parseYmd(input.eventOn);
  if (eventOn <= today()) throw new ApiError(400, "The event date must be in the future");
  const event = await prisma.bigEvent.create({
    data: { userId, name: input.name, shortName: input.shortName, details: input.details, eventOn, planStart: today(), target: input.target, saved: input.saved, reminderDays: input.reminderDays },
  });
  await syncOneEvent(userId, event.id);
  return toEventDto((await repo.findEvent(userId, event.id))!);
}

export async function updateEvent(userId: string, id: string, patch: UpdateEventInput) {
  if (!(await repo.findEvent(userId, id))) throw notFound("Event");
  await prisma.bigEvent.update({ where: { id }, data: { ...patch, eventOn: patch.eventOn ? parseYmd(patch.eventOn) : undefined } });
  await syncOneEvent(userId, id);
  return toEventDto((await repo.findEvent(userId, id))!);
}

export async function deleteEvent(userId: string, id: string) {
  const event = await repo.findEvent(userId, id);
  if (!event) throw notFound("Event");
  const link = await repo.findLink(userId);
  if (link && event.calendarEventId) await calendarFor(link).remove(link, event.calendarEventId);
  await prisma.bigEvent.delete({ where: { id } });
  return { deleted: id, name: event.name };
}

/** Puts money aside for the event. With a walletId, the money also leaves that wallet (tracker, Goals bucket). */
export async function setAside(userId: string, id: string, input: { amount: bigint; walletId?: string }) {
  const event = await repo.findEvent(userId, id);
  if (!event) throw notFound("Event");
  let transaction = null;
  if (input.walletId) {
    const goalCategory = (await tracker.listCategories()).find((c) => c.name === "Goal contribution");
    const recorded = await tracker.recordTransaction(
      userId,
      { type: "EXPENSE", amount: input.amount, walletId: input.walletId, description: `Set aside · ${event.name}`, categoryId: goalCategory?.id, bucket: "GOALS" },
      { learn: false },
    );
    transaction = recorded.transaction;
  }
  const updated = await prisma.bigEvent.update({ where: { id }, data: { saved: { increment: input.amount } } });
  return { event: toEventDto(updated), transaction };
}

// ── Google Calendar ──

async function syncOneBill(userId: string, billId: string) {
  const link = await repo.findLink(userId);
  if (!link) return { synced: false, reason: "Google Calendar not connected" };
  const bill = (await repo.findBill(userId, billId))!;
  try {
    const eventId = await pushBill(link, bill);
    return { synced: true, eventId };
  } catch (err) {
    // The bill is saved even if Google is unreachable; "Sync" retries later.
    return { synced: false, reason: (err as Error).message };
  }
}

async function pushBill(link: CalendarLink, bill: BillWithRelations) {
  const adapter = calendarFor(link);
  if (!bill.active) {
    if (bill.calendarEventId) await adapter.remove(link, bill.calendarEventId);
    await prisma.bill.update({ where: { id: bill.id }, data: { calendarEventId: null } });
    return null;
  }
  const eventId = await adapter.upsert(link, {
    userId: bill.userId,
    externalId: bill.calendarEventId,
    title: `${bill.name} · ${formatBDT(bill.amount)}`,
    description: `LifeLedger bill (${FREQ_LABEL[bill.frequency].toLowerCase()}, from ${bill.wallet.name}). Mark it paid in the app.`,
    startsOn: bill.startOn,
    recurrence: recurrenceRule(bill.frequency),
  });
  if (eventId !== bill.calendarEventId) await prisma.bill.update({ where: { id: bill.id }, data: { calendarEventId: eventId } });
  return eventId;
}

async function syncOneEvent(userId: string, eventId: string) {
  const link = await repo.findLink(userId);
  if (!link) return;
  const event = (await repo.findEvent(userId, eventId))!;
  try {
    await pushEvent(link, event);
  } catch (err) {
    console.error("calendar sync failed", err);
  }
}

async function pushEvent(link: CalendarLink, event: BigEvent) {
  const id = await calendarFor(link).upsert(link, {
    userId: event.userId,
    externalId: event.calendarEventId,
    title: `${event.name} · big event`,
    description: `${event.details ?? ""} — target ${formatBDT(event.target)}`,
    startsOn: event.eventOn,
  });
  if (id !== event.calendarEventId) await prisma.bigEvent.update({ where: { id: event.id }, data: { calendarEventId: id } });
  return id;
}

export async function calendarStatus(userId: string) {
  const [link, synced] = await Promise.all([repo.findLink(userId), repo.countSynced(userId)]);
  return {
    mode: link?.mode ?? calendarMode(),
    connected: Boolean(link),
    account: link?.accountEmail ?? null,
    reminders: { popup: "1 day before", email: "3 days before" },
    billsSynced: synced.bills,
    eventsSynced: synced.events,
    lastSyncedAt: link?.lastSyncedAt ?? null,
    summary: link ? `${synced.bills} bills synced · popup 1 day, email 3 days before` : "Not connected",
  };
}

export async function connectCalendar(userId: string) {
  if (calendarMode() === "google") {
    if (!process.env.GOOGLE_CLIENT_ID) throw new ApiError(400, "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or use CALENDAR_MODE=mock");
    // The state is a signed token, so the OAuth callback knows which user came back.
    const state = await signToken({ id: userId, role: "CALENDAR_STATE", name: "calendar" });
    return { mode: "google", connected: false, authUrl: googleAuthUrl(state) };
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  await prisma.calendarLink.upsert({
    where: { userId },
    create: { userId, mode: "mock", accountEmail: user.email },
    update: { mode: "mock" },
  });
  return { ...(await calendarStatus(userId)), message: "Connected (mock mode — events are stored in LifeLedger's database)" };
}

/** OAuth redirect target in google mode: store the tokens, then push every bill and event. */
export async function finishGoogleConnect(code: string, state: string) {
  const who = await readSignedToken(state);
  if (!who || who.role !== "CALENDAR_STATE") throw new ApiError(400, "Invalid OAuth state");
  const token = await exchangeGoogleCode(code);
  await prisma.calendarLink.upsert({
    where: { userId: who.id },
    create: { userId: who.id, mode: "google", accountEmail: token.email, accessToken: token.accessToken, refreshToken: token.refreshToken, tokenExpiresAt: token.expiresAt },
    update: { mode: "google", accountEmail: token.email, accessToken: token.accessToken, refreshToken: token.refreshToken ?? undefined, tokenExpiresAt: token.expiresAt },
  });
  // Counsellors and the admin (LifeLedger's own account) connect to create Google Meet rooms; they have
  // no bills, so the callback sends them back to their own page instead of /bills.
  const { role } = await prisma.user.findUniqueOrThrow({ where: { id: who.id }, select: { role: true } });
  return { ...(await syncCalendar(who.id)), role, userId: who.id };
}

export async function syncCalendar(userId: string) {
  const link = await repo.findLink(userId);
  if (!link) throw new ApiError(409, "Connect Google Calendar first (POST /api/calendar/connect)");
  const bills = await repo.findBills(userId);
  const events = (await repo.findEvents(userId)).filter((e) => e.eventOn >= today());
  const pushed: { title: string; startsOn: string; eventId: string | null; recurrence: string | null }[] = [];
  for (const bill of bills) {
    const id = await pushBill(link, bill);
    if (id) pushed.push({ title: bill.name, startsOn: ymd(bill.startOn), eventId: id, recurrence: recurrenceRule(bill.frequency) });
  }
  for (const event of events) {
    pushed.push({ title: event.name, startsOn: ymd(event.eventOn), eventId: await pushEvent(link, event), recurrence: null });
  }
  await prisma.calendarLink.update({ where: { userId }, data: { lastSyncedAt: now() } });
  return { ...(await calendarStatus(userId)), pushed };
}

/** A dated item from another feature (goal, life event, festival, IOU) to put in Google Calendar. */
export type CalendarDate = { key: string; title: string; description: string; date: Date };

/**
 * Push other features' dates to the connected calendar (the money calendar collects them in the engine layer).
 * Each one is remembered by key, so a second sync updates it instead of adding a copy, and a date that is gone
 * (goal deleted, IOU settled) is removed from the calendar too. Does nothing when no calendar is connected.
 */
export async function pushDates(userId: string, dates: CalendarDate[]) {
  const link = await repo.findLink(userId);
  if (!link) return { pushed: 0, removed: 0 };
  const adapter = calendarFor(link);
  const known = new Map((await prisma.calendarSyncItem.findMany({ where: { userId } })).map((x) => [x.key, x.externalId]));
  for (const d of dates) {
    const externalId = await adapter.upsert(link, { userId, externalId: known.get(d.key) ?? null, title: d.title, description: d.description, startsOn: d.date });
    await prisma.calendarSyncItem.upsert({ where: { userId_key: { userId, key: d.key } }, create: { userId, key: d.key, externalId }, update: { externalId } });
  }
  const gone = [...known.keys()].filter((k) => !dates.some((d) => d.key === k));
  for (const key of gone) {
    await adapter.remove(link, known.get(key)!).catch(() => undefined);
    await prisma.calendarSyncItem.delete({ where: { userId_key: { userId, key } } });
  }
  return { pushed: dates.length, removed: gone.length };
}

export async function disconnectCalendar(userId: string) {
  const link = await repo.findLink(userId);
  if (!link) throw new ApiError(409, "Google Calendar is not connected");
  const adapter = calendarFor(link);
  const [bills, events] = await Promise.all([repo.findBills(userId), repo.findEvents(userId)]);
  for (const item of [...bills, ...events]) {
    if (item.calendarEventId) await adapter.remove(link, item.calendarEventId).catch(() => undefined);
  }
  await prisma.bill.updateMany({ where: { userId }, data: { calendarEventId: null } });
  await prisma.bigEvent.updateMany({ where: { userId }, data: { calendarEventId: null } });
  // The other features' dates (goals, life events, festivals, IOUs) come off the calendar too.
  for (const x of await prisma.calendarSyncItem.findMany({ where: { userId } })) await adapter.remove(link, x.externalId).catch(() => undefined);
  await prisma.calendarSyncItem.deleteMany({ where: { userId } });
  await prisma.calendarLink.delete({ where: { userId } });
  return { connected: false, removedEvents: [...bills, ...events].filter((i) => i.calendarEventId).length };
}

// ── Read by other modules (budget set-asides, shock simulator) ──

/**
 * Seasonal costs for the budget's monthly set-asides: every quarterly or yearly bill, and each
 * upcoming big event that still needs money. `months` = how many months the cost is spread over.
 */
export async function seasonalCosts(userId: string, monthStart: Date) {
  const bills = (await repo.findBills(userId, true)).filter((b) => b.frequency !== "MONTHLY");
  const events = (await repo.findEvents(userId)).filter((e) => e.eventOn >= addMonths(monthStart, 1, 1) && e.target > e.saved);
  return [
    ...bills.map((b) => {
      const next = dueDatesBetween(b, monthStart, addMonths(monthStart, 13, 1))[0] ?? null;
      return { name: b.name, categoryName: b.category.name, amount: b.amount, months: b.frequency === "QUARTERLY" ? 3 : 12, note: `${FREQ_LABEL[b.frequency]} ${formatBDT(b.amount)}${next ? ` · next due ${fmtDay(next)}` : ""}` };
    }),
    ...events.map((e) => {
      // Months from this budget month up to the event's month (at least one).
      const months = Math.max(1, (e.eventOn.getUTCFullYear() - monthStart.getUTCFullYear()) * 12 + e.eventOn.getUTCMonth() - monthStart.getUTCMonth());
      return { name: e.name, categoryName: null, amount: e.target - e.saved, months, note: `Big event ${fmtDay(e.eventOn)} · ${formatBDT(e.target - e.saved)} still to set aside` };
    }),
  ];
}

/** Every active bill due in a month, in due-date order (the shock simulator's "bills at risk"). */
export async function billsDueIn(userId: string, month: string) {
  const { start, end } = monthRange(month);
  const bills = await repo.findBills(userId, true);
  return bills
    .flatMap((b) => dueDatesBetween(b, start, end).map((dueOn) => ({ name: b.name, amount: b.amount, dueOn, categoryName: b.category.name })))
    .sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

/** Active monthly bills (the recovery planner ranks them into tiers). */
export async function monthlyBills(userId: string) {
  const bills = (await repo.findBills(userId, true)).filter((b) => b.frequency === "MONTHLY");
  return bills.map((b) => ({ id: b.id, name: b.name, amount: b.amount, categoryName: b.category.name }));
}

/** Paid occurrences of one bill, oldest first (the debt manager turns paid installments into debt payments). */
export async function paymentsOf(userId: string, billId: string) {
  return prisma.billPayment.findMany({
    where: { billId, bill: { userId } },
    orderBy: { dueOn: "asc" },
    select: { transactionId: true, dueOn: true, paidAt: true, amount: true },
  });
}

/** Pause (or resume) bills — Recovery Mode pauses Tier 3 bills and resumes them when the normal plan returns. */
export async function setBillsActive(userId: string, ids: string[], active: boolean) {
  for (const id of ids) {
    if (await repo.findBill(userId, id)) await updateBill(userId, id, { active });
  }
}
