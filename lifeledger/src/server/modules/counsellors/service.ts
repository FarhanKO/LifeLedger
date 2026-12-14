// Member 4 · Shifat — Counsellor & Emergency Help Directory and Booking.
// (The community forum lives in modules/forum; paid sessions in modules/consultations.)
import type { Counsellor } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, toPaisa, type Paisa } from "@/server/core/money";
import { addDays, dhakaDay, dhakaStart, now, parseYmd, today, ymd } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import { fillTemplate, initialsOf, slotStarts, smartMatch, specializationFor, type EmergencyType, type RiskSignals } from "./rules";

/** The counsellor application form, for sign-up (accounts module) to validate — other modules only import service.ts. */
export { applicationSchema } from "./schemas";

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
const WINDOW_DAYS = 14; // slots are offered two weeks ahead

export function slotLabel(at: Date) {
  const day = ymd(dhakaDay(at)) === ymd(today()) ? "Today" : dayFmt.format(at);
  return `${day} · ${timeFmt.format(at).toUpperCase()}`;
}

/**
 * Turn weekly availability into real slots for the next two weeks (skipping leave days).
 * Existing slots are kept (skipDuplicates), so a booked slot is never touched.
 */
export async function ensureSlots(counsellorIds?: string[]) {
  const counsellors = await prisma.counsellor.findMany({
    where: { status: "APPROVED", id: counsellorIds ? { in: counsellorIds } : undefined },
    include: { availability: true, leaves: true },
  });
  const data = counsellors.flatMap((c) => {
    const leave = new Set(c.leaves.map((l) => ymd(l.day)));
    return slotStarts(c.availability, today(), WINDOW_DAYS, leave)
      .filter((at) => at > now())
      .map((startsAt) => ({ counsellorId: c.id, startsAt }));
  });
  if (data.length) await prisma.counsellorSlot.createMany({ data, skipDuplicates: true });
}

/** The user's biggest risk (from the emergency-fund analyzer) decides Smart Match. */
async function signals(userId: string): Promise<RiskSignals | null> {
  return emergency.riskSignals(userId).catch(() => null);
}

type CardInput = Counsellor & { slots: { startsAt: Date }[] };

function cardDto(c: CardInput, bestMatch: boolean) {
  return {
    id: c.id, name: c.name, initials: c.initials, tone: c.tone, credential: c.credential, experienceYears: c.experienceYears,
    verified: c.status === "APPROVED",
    specializations: c.specializations, languages: c.languages.join(", "),
    rating: c.reviews ? (c.ratingX10 / 10).toFixed(1) : "New", reviews: c.reviews, fee: Number(c.fee) / 100, feeText: formatBDT(c.fee), minutes: c.minutes,
    bestMatch, nextSlot: c.slots[0] ? slotLabel(c.slots[0].startsAt) : "No open slots in the next 2 weeks",
  };
}

/** Public homepage: how many approved counsellors there are, how many topics they cover, and the top-rated few.
 *  Only listing details are returned (no login, email or phone). */
export async function showcase(limit = 3) {
  const rows = await prisma.counsellor.findMany({
    where: { status: "APPROVED" },
    include: { slots: { where: { status: "OPEN", startsAt: { gte: now() } }, orderBy: { startsAt: "asc" }, take: 1 } },
    orderBy: [{ ratingX10: "desc" }, { sortOrder: "asc" }],
  });
  return {
    count: rows.length,
    topics: new Set(rows.flatMap((c) => c.specializations)).size,
    counsellors: rows.slice(0, limit).map((c) => cardDto(c, false)),
  };
}

type Filters = { q?: string; specialization?: string; language?: string; minFee?: number; maxFee?: number; minRating?: number; date?: string };

/** Search + filter approved counsellors; Smart Match puts the right specialists first. */
export async function search(userId: string, f: Filters) {
  await ensureSlots();
  const match = smartMatch(await signals(userId));
  const day = f.date ? parseYmd(f.date) : null;
  const openFrom = day && dhakaStart(day) > now() ? dhakaStart(day) : now();
  const openTo = day ? dhakaStart(addDays(day, 1)) : undefined;
  const fee: { gte?: Paisa; lte?: Paisa } = {};
  if (f.minFee !== undefined) fee.gte = toPaisa(f.minFee);
  if (f.maxFee !== undefined) fee.lte = toPaisa(f.maxFee);
  const rows = await prisma.counsellor.findMany({
    where: {
      status: "APPROVED",
      specializations: f.specialization ? { has: f.specialization } : undefined,
      languages: f.language ? { has: f.language } : undefined,
      fee: Object.keys(fee).length ? fee : undefined,
      ratingX10: f.minRating ? { gte: Math.round(f.minRating * 10) } : undefined,
      // "Name or topic": the name, the credential or one of the specialisations.
      OR: f.q
        ? [
            { name: { contains: f.q, mode: "insensitive" } },
            { credential: { contains: f.q, mode: "insensitive" } },
            { specializations: { hasSome: [f.q, ...SPEC_WORDS.filter((s) => s.toLowerCase().includes(f.q!.toLowerCase()))] } },
          ]
        : undefined,
      // Available date: at least one open slot that day.
      slots: day ? { some: { status: "OPEN", startsAt: { gte: openFrom, lt: openTo } } } : undefined,
    },
    include: { slots: { where: { startsAt: { gte: openFrom, lt: openTo }, status: "OPEN" }, orderBy: { startsAt: "asc" }, take: 1 } },
    orderBy: { sortOrder: "asc" },
  });
  // Specialists for the biggest risk first, then by rating.
  const sorted = [...rows].sort((a, b) => Number(b.specializations.includes(match.topic)) - Number(a.specializations.includes(match.topic)) || b.ratingX10 - a.ratingX10);
  return {
    smartMatch: { topic: match.topic, message: `Your biggest risk right now: ${match.reason}. ${match.topic} specialists are shown first.` },
    count: sorted.length,
    counsellors: sorted.map((c, i) => cardDto(c, i === 0 && c.specializations.includes(match.topic))),
  };
}

const SPEC_WORDS = ["Debt & rescheduling", "Budgeting", "Family planning", "Freelancer finances", "Tax & investment", "Retirement"];

/** One counsellor: profile, credentials, reviews and 7 days of slots from `from` (booked ones show as Unavailable). */
export async function profile(id: string, from?: string) {
  await ensureSlots([id]);
  const c = await prisma.counsellor.findUnique({ where: { id }, include: { leaves: true } });
  if (!c || c.status !== "APPROVED") throw notFound("Counsellor");
  const start = from ? parseYmd(from) : today();
  const slots = await prisma.counsellorSlot.findMany({ where: { counsellorId: id, startsAt: { gte: dhakaStart(start), lt: dhakaStart(addDays(start, 7)) } }, orderBy: { startsAt: "asc" } });
  const leave = new Set(c.leaves.map((l) => ymd(l.day)));
  const reviews = await prisma.booking.findMany({
    where: { counsellorId: id, rating: { not: null } }, orderBy: { startsAt: "desc" }, take: 5,
    select: { rating: true, review: true, topic: true, startsAt: true },
  });
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const daySlots = slots.filter((s) => ymd(dhakaDay(s.startsAt)) === ymd(day));
    return {
      date: ymd(day),
      weekday: new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(day),
      day: day.getUTCDate(),
      onLeave: leave.has(ymd(day)),
      slots: leave.has(ymd(day)) ? [] : daySlots.map((s) => ({ id: s.id, time: timeFmt.format(s.startsAt).toUpperCase(), available: s.status === "OPEN" && s.startsAt > now() })),
    };
  });
  const open = slots.filter((s) => s.status === "OPEN" && s.startsAt > now());
  return {
    ...cardDto({ ...c, slots: open }, false),
    about: c.about,
    week,
    reviewList: reviews.map((r) => ({ rating: r.rating!, review: r.review, topic: r.topic, when: dayFmt.format(r.startsAt) })),
  };
}

/** Book an open slot. The slot flips to BOOKED in the same DB transaction, so it can't be double-booked. */
export async function book(userId: string, input: { slotId: string; topic: string; note?: string }) {
  const slot = await prisma.counsellorSlot.findUnique({ where: { id: input.slotId }, include: { counsellor: { include: { leaves: true } } } });
  if (!slot || slot.counsellor.status !== "APPROVED") throw notFound("Slot");
  if (slot.startsAt <= now()) throw new ApiError(400, "That slot is in the past");
  if (slot.counsellor.leaves.some((l) => ymd(l.day) === ymd(dhakaDay(slot.startsAt)))) throw new ApiError(409, "The counsellor is on leave that day");
  const booking = await prisma.$transaction(async (db) => {
    // updateMany with status OPEN in the filter = an atomic "claim": only one request can win.
    const claimed = await db.counsellorSlot.updateMany({ where: { id: slot.id, status: "OPEN" }, data: { status: "BOOKED" } });
    if (claimed.count === 0) throw new ApiError(409, "That slot is no longer available");
    return db.booking.create({
      data: {
        userId, counsellorId: slot.counsellorId, slotId: slot.id, startsAt: slot.startsAt, minutes: slot.counsellor.minutes,
        topic: input.topic, note: input.note, fee: slot.counsellor.fee, status: "PENDING",
        events: [{ step: "Requested", at: now().toISOString() }],
      },
    });
  });
  return { id: booking.id, status: booking.status, counsellor: slot.counsellor.name, when: slotLabel(slot.startsAt), feeText: formatBDT(booking.fee), message: "Request sent. You pay after the counsellor accepts." };
}

/** Emergency Help Directory: one tap books the earliest open slot of a fitting counsellor. */
export async function bookEarliest(userId: string, type: EmergencyType) {
  await ensureSlots();
  const specialization = specializationFor(type);
  const find = (withSpecialization: boolean) =>
    prisma.counsellorSlot.findFirst({
      where: { status: "OPEN", startsAt: { gt: now() }, counsellor: { status: "APPROVED", specializations: withSpecialization ? { has: specialization } : undefined } },
      orderBy: { startsAt: "asc" },
    });
  const slot = (await find(true)) ?? (await find(false));
  if (!slot) throw new ApiError(404, "No counsellor has an open slot in the next two weeks");
  const topic = `Urgent help · ${TYPE_LABEL[type]}`;
  return book(userId, { slotId: slot.id, topic, note: "Booked from the Emergency Help Directory." });
}

const TYPE_LABEL: Record<EmergencyType, string> = { MEDICAL: "medical crisis", LEGAL: "legal or harassment problem", DEBT: "debt stress", INSURANCE: "insurance claim", JOB_LOSS: "job loss" };

// ── Emergency Help Directory (admin-maintained) ──

type ContactInput = { type: string; title: string; subtitle: string; action: string; phone?: string; link?: string; template?: string; icon: string; sortOrder: number };

/** Directory entries; letter templates are filled with the user's own name and loans. */
export async function emergencyHelp(user: { id: string; name: string } | null, type?: string) {
  const rows = await prisma.emergencyContact.findMany({ where: { type }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  const plan = user ? await onboarding.planningInputs(user.id) : null;
  const loans = plan?.debts.length ? plan.debts.map((d) => `${d.name} (${formatBDT(d.balance)} outstanding)`).join(", ") : "my loan";
  const values = { name: user?.name ?? "", loans, emi: plan ? formatBDT(plan.emis) : "my installment" };
  return rows.map((r) => ({
    id: r.id, type: r.type, typeLabel: TYPE_LABEL[r.type as EmergencyType] ?? r.type, title: r.title, subtitle: r.subtitle, action: r.action,
    phone: r.phone, link: r.link, icon: r.icon, sortOrder: r.sortOrder,
    template: r.template ? (user ? fillTemplate(r.template, values) : r.template) : null,
  }));
}

export async function createContact(input: ContactInput) {
  const r = await prisma.emergencyContact.create({ data: input });
  return { id: r.id, title: r.title };
}

export async function updateContact(id: string, patch: Partial<ContactInput>) {
  if (!(await prisma.emergencyContact.findUnique({ where: { id } }))) throw notFound("Directory entry");
  const r = await prisma.emergencyContact.update({ where: { id }, data: patch });
  return { id: r.id, title: r.title };
}

export async function deleteContact(id: string) {
  if (!(await prisma.emergencyContact.findUnique({ where: { id } }))) throw notFound("Directory entry");
  await prisma.emergencyContact.delete({ where: { id } });
  return { deleted: id };
}

// ── Counsellor desk: the counsellor manages their own listing ──

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

async function mine(userId: string) {
  const c = await prisma.counsellor.findUnique({ where: { userId } });
  if (!c) throw new ApiError(404, "No counsellor profile for this login — apply as a counsellor first");
  return c;
}

export async function myListing(userId: string) {
  const own = await prisma.counsellor.findUnique({ where: { userId }, select: { id: true } });
  if (own) await ensureSlots([own.id]);
  const c = await prisma.counsellor.findUnique({
    where: { userId },
    include: { availability: { orderBy: [{ weekday: "asc" }, { time: "asc" }] }, leaves: { where: { day: { gte: today() } }, orderBy: { day: "asc" } } },
  });
  if (!c) throw new ApiError(404, "No counsellor profile for this login — apply as a counsellor first");
  // Open future slots: shown on the desk and used when proposing a new time to a user.
  const open = await prisma.counsellorSlot.findMany({ where: { counsellorId: c.id, status: "OPEN", startsAt: { gt: now() } }, orderBy: { startsAt: "asc" }, take: 40 });
  return {
    openSlots: open.map((s) => ({ id: s.id, label: slotLabel(s.startsAt) })),
    id: c.id, name: c.name, initials: c.initials, credential: c.credential, experienceYears: c.experienceYears, about: c.about,
    specializations: c.specializations, languages: c.languages, fee: Number(c.fee) / 100, feeText: formatBDT(c.fee), minutes: c.minutes,
    status: c.status, reviewNote: c.reviewNote,
    rating: c.reviews ? (c.ratingX10 / 10).toFixed(1) : "New", reviews: c.reviews,
    availability: c.availability.map((a) => ({ id: a.id, weekday: a.weekday, weekdayLabel: WEEKDAYS[a.weekday], time: a.time })),
    leaves: c.leaves.map((l) => ({ id: l.id, day: ymd(l.day), label: dayFmt.format(dhakaStart(l.day)) })),
  };
}

export async function updateListing(userId: string, patch: { about?: string; specializations?: string[]; languages?: string[]; fee?: Paisa; minutes?: number }) {
  const c = await mine(userId);
  await prisma.counsellor.update({ where: { id: c.id }, data: patch });
  return myListing(userId);
}

export async function addAvailability(userId: string, input: { weekday: number; time: string }) {
  const c = await mine(userId);
  const exists = await prisma.availabilityRule.findUnique({ where: { counsellorId_weekday_time: { counsellorId: c.id, ...input } } });
  if (exists) throw new ApiError(409, `You already offer ${WEEKDAYS[input.weekday]} ${input.time}`);
  await prisma.availabilityRule.create({ data: { counsellorId: c.id, ...input } });
  await ensureSlots([c.id]);
  return myListing(userId);
}

/** Remove a weekly time: its future open slots disappear; booked ones stay. */
export async function removeAvailability(userId: string, id: string) {
  const c = await mine(userId);
  const rule = await prisma.availabilityRule.findFirst({ where: { id, counsellorId: c.id } });
  if (!rule) throw notFound("Availability");
  await prisma.availabilityRule.delete({ where: { id } });
  const open = await prisma.counsellorSlot.findMany({ where: { counsellorId: c.id, status: "OPEN", startsAt: { gt: now() } } });
  const gone = open.filter((s) => {
    const local = new Date(s.startsAt.getTime() + 6 * 3600 * 1000);
    const hhmm = `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
    return local.getUTCDay() === rule.weekday && hhmm === rule.time;
  });
  await prisma.counsellorSlot.deleteMany({ where: { id: { in: gone.map((s) => s.id) } } });
  return myListing(userId);
}

/** A leave day: open slots that day are removed; already-booked sessions must be handled first. */
export async function addLeave(userId: string, dayText: string) {
  const c = await mine(userId);
  const day = parseYmd(dayText);
  if (day < today()) throw new ApiError(400, "Leave must be today or later");
  const booked = await prisma.counsellorSlot.count({ where: { counsellorId: c.id, status: "BOOKED", startsAt: { gte: dhakaStart(day), lt: dhakaStart(addDays(day, 1)) } } });
  if (booked) throw new ApiError(409, `You have ${booked} booked session(s) that day — decline or reschedule them first`);
  await prisma.$transaction([
    prisma.counsellorLeave.upsert({ where: { counsellorId_day: { counsellorId: c.id, day } }, create: { counsellorId: c.id, day }, update: {} }),
    prisma.counsellorSlot.deleteMany({ where: { counsellorId: c.id, status: "OPEN", startsAt: { gte: dhakaStart(day), lt: dhakaStart(addDays(day, 1)) } } }),
  ]);
  return myListing(userId);
}

export async function removeLeave(userId: string, id: string) {
  const c = await mine(userId);
  const leave = await prisma.counsellorLeave.findFirst({ where: { id, counsellorId: c.id } });
  if (!leave) throw notFound("Leave day");
  await prisma.counsellorLeave.delete({ where: { id } });
  await ensureSlots([c.id]);
  return myListing(userId);
}

// ── Applications (counsellor sign-up) and admin verification ──

const TONES = ["blue", "green", "amber", "violet"];

/** A counsellor's application; it stays PENDING until an admin checks the credentials. */
export async function apply(user: { id: string; name: string }, input: { credential: string; experienceYears: number; specializations: string[]; languages: string[]; fee: Paisa; about?: string }) {
  if (await prisma.counsellor.findUnique({ where: { userId: user.id } })) throw new ApiError(409, "You have already applied");
  const count = await prisma.counsellor.count();
  const c = await prisma.counsellor.create({
    data: { userId: user.id, name: user.name, initials: initialsOf(user.name), tone: TONES[count % TONES.length], sortOrder: count, status: "PENDING", ...input },
  });
  return { id: c.id, status: c.status };
}

export async function applications() {
  const rows = await prisma.counsellor.findMany({ include: { user: { select: { email: true, phone: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }] });
  return rows.map((c) => ({
    id: c.id, name: c.name, email: c.user?.email ?? null, phone: c.user?.phone ?? null, credential: c.credential, experienceYears: c.experienceYears,
    specializations: c.specializations, languages: c.languages, feeText: formatBDT(c.fee), about: c.about, status: c.status, reviewNote: c.reviewNote,
    applied: dayFmt.format(c.createdAt),
  }));
}

/** Approve (listed and bookable) or reject with a reason (hidden from the directory). */
export async function reviewApplication(id: string, action: "APPROVE" | "REJECT", reason?: string) {
  if (!(await prisma.counsellor.findUnique({ where: { id } }))) throw notFound("Counsellor");
  const c = await prisma.counsellor.update({
    where: { id },
    data: action === "APPROVE" ? { status: "APPROVED", reviewNote: null } : { status: "REJECTED", reviewNote: reason },
  });
  if (action === "APPROVE") await ensureSlots([c.id]);
  return { id: c.id, name: c.name, status: c.status, reviewNote: c.reviewNote };
}
