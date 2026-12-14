// Calendar adapter. CALENDAR_MODE=mock stores events in our own CalendarEvent table (works offline,
// no keys). CALENDAR_MODE=google calls the real Google Calendar API v3 with the user's OAuth tokens.
import type { CalendarLink } from "@/generated/prisma/client";
import { addDays, ymd } from "@/server/core/time";
import { prisma } from "@/server/infra/db";

export type CalendarEventInput = {
  userId: string;
  externalId?: string | null; // set when the event already exists → update instead of create
  title: string;
  description?: string;
  startsOn: Date; // all-day event on this day
  recurrence?: string | null; // e.g. "RRULE:FREQ=MONTHLY;INTERVAL=1"
};

export interface CalendarAdapter {
  upsert(link: CalendarLink, event: CalendarEventInput): Promise<string>; // returns the event id
  remove(link: CalendarLink, externalId: string): Promise<void>;
}

/** Reminders from the requirement: popup 1 day before, email 3 days before (stored on the link). */
function reminders(link: CalendarLink) {
  return [
    { method: "popup", minutes: link.popupMinutes },
    { method: "email", minutes: link.emailMinutes },
  ];
}

// ── Mock twin ──

const mockCalendar: CalendarAdapter = {
  async upsert(link, ev) {
    const data = { title: ev.title, startsOn: ev.startsOn, recurrence: ev.recurrence ?? null, reminders: reminders(link) };
    if (ev.externalId) {
      const found = await prisma.calendarEvent.findUnique({ where: { externalId: ev.externalId } });
      if (found) {
        await prisma.calendarEvent.update({ where: { externalId: ev.externalId }, data });
        return ev.externalId;
      }
    }
    const externalId = `mock_${crypto.randomUUID().slice(0, 12)}`;
    await prisma.calendarEvent.create({ data: { ...data, userId: ev.userId, externalId } });
    return externalId;
  },
  async remove(_link, externalId) {
    await prisma.calendarEvent.deleteMany({ where: { externalId } });
  },
};

// ── Real Google Calendar ──

const GOOGLE_EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

/** A valid access token, refreshed with the stored refresh token when it has expired. */
async function accessToken(link: CalendarLink): Promise<string> {
  if (link.accessToken && link.tokenExpiresAt && link.tokenExpiresAt.getTime() > Date.now() + 60_000) return link.accessToken;
  if (!link.refreshToken) throw new Error("Google Calendar is not connected (no refresh token)");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: link.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google token refresh failed (${res.status})`);
  const token = (await res.json()) as { access_token: string; expires_in: number };
  await prisma.calendarLink.update({
    where: { id: link.id },
    data: { accessToken: token.access_token, tokenExpiresAt: new Date(Date.now() + token.expires_in * 1000) },
  });
  return token.access_token;
}

const googleCalendar: CalendarAdapter = {
  async upsert(link, ev) {
    const headers = { Authorization: `Bearer ${await accessToken(link)}`, "Content-Type": "application/json" };
    const body = JSON.stringify({
      summary: ev.title,
      description: ev.description,
      start: { date: ymd(ev.startsOn) },
      end: { date: ymd(addDays(ev.startsOn, 1)) },
      recurrence: ev.recurrence ? [ev.recurrence] : undefined,
      reminders: { useDefault: false, overrides: reminders(link) },
    });
    if (ev.externalId) {
      const res = await fetch(`${GOOGLE_EVENTS}/${ev.externalId}`, { method: "PUT", headers, body, signal: AbortSignal.timeout(15_000) });
      if (res.ok) return ev.externalId;
      if (res.status !== 404 && res.status !== 410) throw new Error(`Google Calendar update failed (${res.status})`);
      // The user deleted it in Google → fall through and create it again.
    }
    const res = await fetch(GOOGLE_EVENTS, { method: "POST", headers, body, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Google Calendar create failed (${res.status})`);
    return ((await res.json()) as { id: string }).id;
  },
  async remove(link, externalId) {
    const res = await fetch(`${GOOGLE_EVENTS}/${externalId}`, {
      method: "DELETE",
      signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${await accessToken(link)}` },
    });
    if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`Google Calendar delete failed (${res.status})`);
  },
};

export function calendarMode(): "mock" | "google" {
  return process.env.CALENDAR_MODE === "google" ? "google" : "mock";
}

export function calendarFor(link: CalendarLink): CalendarAdapter {
  return link.mode === "google" ? googleCalendar : mockCalendar;
}

// ── OAuth 2.0 (only used in google mode) ──

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: `${process.env.APP_URL}/api/calendar/callback`,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/calendar.events openid email",
    access_type: "offline", // gives us a refresh token
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function exchangeGoogleCode(code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: `${process.env.APP_URL}/api/calendar/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status})`);
  const token = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string };
  // The id_token is a JWT; its middle part holds the Google account email.
  const email = token.id_token ? (JSON.parse(Buffer.from(token.id_token.split(".")[1], "base64url").toString()).email as string) : null;
  return { accessToken: token.access_token, refreshToken: token.refresh_token ?? null, expiresAt: new Date(Date.now() + token.expires_in * 1000), email };
}

// ── Google Meet for paid consultations (Member 4) ──

/**
 * Creates the session as a calendar event with a Google Meet link.
 * google mode: the event goes in the HOST's Google Calendar (the counsellor's, or LifeLedger's own account)
 * through the Calendar API's conference data (conferenceDataVersion=1), and everyone else is invited by
 * email. Google returns a real, working Meet link.
 * Mock twin: one event per person in our own table and NO link — a made-up Meet code would open
 * Google's "check your meeting code" page, so the counsellor supplies the real room when they start the call.
 */
export async function createMeeting(
  host: CalendarLink | null,
  ev: { title: string; startsAt: Date; minutes: number; userIds: string[]; guestEmails: string[] },
): Promise<{ eventId: string; meetLink: string | null }> {
  if (host && host.mode === "google") {
    const res = await fetch(`${GOOGLE_EVENTS}?conferenceDataVersion=1&sendUpdates=all`, {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${await accessToken(host)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: ev.title,
        start: { dateTime: ev.startsAt.toISOString() },
        end: { dateTime: new Date(ev.startsAt.getTime() + ev.minutes * 60_000).toISOString() },
        attendees: ev.guestEmails.map((email) => ({ email })),
        conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } },
        reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 1440 }, { method: "email", minutes: 60 }] },
      }),
    });
    if (!res.ok) throw new Error(`Google Meet create failed (${res.status})`);
    const data = (await res.json()) as { id: string; hangoutLink?: string };
    return { eventId: data.id, meetLink: data.hangoutLink ?? null };
  }
  const day = new Date(Date.UTC(ev.startsAt.getUTCFullYear(), ev.startsAt.getUTCMonth(), ev.startsAt.getUTCDate()));
  const eventId = `mock_meet_${crypto.randomUUID().slice(0, 8)}`;
  const reminders = [{ method: "popup", minutes: 1440 }];
  // The first person gets eventId, the other "<eventId>_guest" (so both can be found and removed together).
  await prisma.calendarEvent.createMany({
    data: ev.userIds.map((userId, i) => ({ userId, externalId: i === 0 ? eventId : `${eventId}_guest`, title: ev.title, startsOn: day, reminders })),
  });
  return { eventId, meetLink: null };
}

/** Remove the session from both calendars (cancelled session, or a mock event replaced by a real one). */
export async function removeMeeting(host: CalendarLink | null, eventId: string) {
  if (host && host.mode === "google" && !eventId.startsWith("mock_")) {
    await googleCalendar.remove(host, eventId); // Google also removes it for the invited guest
    return;
  }
  await prisma.calendarEvent.deleteMany({ where: { externalId: { in: [eventId, `${eventId}_guest`] } } });
}
