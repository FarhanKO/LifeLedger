// Member 3 · Taufiqur — Financial Risk Alerts (Resend email + Web Push).
// Detectors run daily (cron) and in real time after each new transaction. Each risk is stored once (dedupe key);
// critical ones are also emailed and pushed, except during the user's quiet hours (held, then sent).
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, takaToPaisa } from "@/server/core/money";
import { addDays, daysInMonth, dhakaClock, dhakaDay, fmtDay, monthKey, monthRange, now, today } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import { emailMode, sendEmail, verifyWebhook } from "@/server/infra/email";
import { pushMode, sendPush, vapidPublicKey } from "@/server/infra/push";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as goals from "@/server/modules/goals/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { budgetOverrun, cashShortage, debtBurden, goalBehind, groupBySegment, inQuietHours, largeTransaction, lowFund, SEGMENTS, type Draft } from "./rules";

export const KIND_LABEL: Record<string, string> = {
  BUDGET_OVERRUN: "Budget overrun", CASH_SHORTAGE: "Cash shortage", DEBT_BURDEN: "Debt burden", LOW_FUND: "Low emergency fund", LARGE_TX: "Large transaction", GOAL_BEHIND: "Goal behind",
};

async function prefs(userId: string) {
  return prisma.alertPreference.upsert({ where: { userId }, create: { userId }, update: {} });
}

// ── Detecting ──

/** The month's budget vs the plan. Rent, bills, EMI and savings count once; only day-to-day lines are projected. */
async function budgetCheck(userId: string, month: string, t: Date): Promise<Draft | null> {
  const b = await budget.getBudget(userId, month).catch(() => null);
  if (!b) return null;
  const lines = b.groups.flatMap((g) => g.lines);
  // Day-to-day lines: the unlocked essentials (group 2: groceries, transport) and discretionary (group 6).
  const once = lines.filter((l) => l.locked || (l.groupNo !== 2 && l.groupNo !== 6));
  const fixed = once.reduce((sum, l) => sum + takaToPaisa(Math.max(l.planned, l.spent)), 0n);
  const daily = takaToPaisa(b.spent) - once.reduce((sum, l) => sum + takaToPaisa(l.spent), 0n); // includes spending outside any line
  const { start } = monthRange(month);
  return budgetOverrun({ planned: takaToPaisa(b.planned), spent: takaToPaisa(b.spent), fixed, daily, dayOfMonth: t.getUTCDate(), daysInMonth: daysInMonth(start.getUTCFullYear(), start.getUTCMonth()), month });
}

/** Run every detector for one user. Returns the drafts that apply right now. */
async function detect(userId: string): Promise<Draft[]> {
  const p = await prefs(userId);
  const t = today();
  const month = monthKey(t);
  const drafts: (Draft | null)[] = [];

  drafts.push(await budgetCheck(userId, month, t));
  const [upcoming, wallets] = await Promise.all([bills.upcoming(userId, p.shortageDays), tracker.walletTotal(userId)]);
  drafts.push(cashShortage({ billsDue: takaToPaisa(upcoming.total), available: wallets.total, days: p.shortageDays, day: month + "-" + String(t.getUTCDate()).padStart(2, "0") }));

  const plan = await onboarding.planningInputs(userId);
  if (plan) {
    const installments = await debt.monthlyInstallments(userId);
    drafts.push(debtBurden({ installments: installments.total, income: plan.safeBaseline, thresholdPct: p.dtiPct, month }));
    const fund = await emergency.fundStatus(userId).catch(() => null);
    if (fund) drafts.push(lowFund({ saved: fund.saved, essentials: plan.essentials, months: p.fundMonths, month }));
  }
  for (const g of await goals.progress(userId)) drafts.push(goalBehind({ goalId: g.id, name: g.name, saved: g.saved, expected: g.expected, month }));
  return drafts.filter((d): d is Draft => d !== null && !p.mutedKinds.includes(d.kind));
}

/** Store new alerts (a risk already raised is skipped by its dedupe key) and deliver the critical ones. */
async function raise(userId: string, drafts: Draft[]) {
  const created = [];
  for (const d of drafts) {
    const exists = await prisma.alert.findUnique({ where: { userId_dedupeKey: { userId, dedupeKey: d.key } } });
    if (exists) continue;
    const alert = await prisma.alert.create({
      data: { userId, kind: d.kind, severity: d.severity, title: d.title, body: d.body, link: d.link, linkLabel: d.linkLabel, dedupeKey: d.key, createdAt: now() },
    });
    created.push(alert);
    if (d.severity === "CRITICAL") await deliver(userId, alert.id);
  }
  return created;
}

/** Daily scan for one user (also the "Run check now" button). */
export async function scan(userId: string) {
  const created = await raise(userId, await detect(userId));
  return { created: created.length, titles: created.map((a) => a.title) };
}

/** Cron: scan everyone who has an assessment, then send emails held during quiet hours. */
export async function scanAll() {
  const users = await prisma.assessmentSnapshot.findMany({ distinct: ["userId"], select: { userId: true } });
  let created = 0;
  for (const u of users) created += (await scan(u.userId)).created;
  const released = await releaseHeld();
  return { users: users.length, created, released };
}

/**
 * Real-time check after a transaction is recorded: is it unusually large for its category, and has it pushed
 * the month's budget over? (Called from the event bus in src/server/container.ts.)
 */
export async function checkTransaction(userId: string, transactionId: string) {
  const tx = await tracker.transactionFacts(userId, transactionId);
  if (!tx || tx.type !== "EXPENSE") return [];
  const p = await prefs(userId);
  const average = await tracker.categoryAverage(userId, tx.category, 90, tx.id);
  const drafts: (Draft | null)[] = [largeTransaction({ amount: tx.amount, average, multiple: p.largeTxMultiple, category: tx.category, description: tx.description, txId: tx.id })];
  const t = today();
  const month = monthKey(t);
  drafts.push(await budgetCheck(userId, month, t));
  return raise(userId, drafts.filter((d): d is Draft => d !== null && !p.mutedKinds.includes(d.kind)));
}

/** A deleted transaction no longer needs its "large transaction" alert (called from the event bus on delete). */
export async function forgetTransaction(userId: string, transactionId: string) {
  await prisma.alert.deleteMany({ where: { userId, dedupeKey: `LARGE_TX|${transactionId}` } });
}

// ── Delivering ──

function emailBody(title: string, body: string, link: string, linkLabel: string) {
  const url = `${process.env.APP_URL ?? "http://localhost:1430"}${link}`;
  return {
    text: `${title}\n\n${body}\n\n${linkLabel}: ${url}\n\n— LifeLedger risk alerts. Change alerts in Settings.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px"><h2 style="color:#1A1D29">${title}</h2><p style="color:#4A5065">${body}</p><p><a href="${url}" style="background:#14161F;color:#fff;padding:10px 16px;border-radius:999px;text-decoration:none">${linkLabel}</a></p><p style="color:#A5ABBD;font-size:12px">LifeLedger risk alerts · change them in Settings</p></div>`,
  };
}

/** Email + push for one alert, honouring the user's channels and quiet hours. */
async function deliver(userId: string, alertId: string) {
  const [p, user, alert, subs] = await Promise.all([
    prefs(userId), prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } }),
    prisma.alert.findUniqueOrThrow({ where: { id: alertId } }), prisma.pushSubscription.findMany({ where: { userId } }),
  ]);
  const quiet = inQuietHours(dhakaClock(now()), p.quietStart, p.quietEnd);
  const body = emailBody(alert.title, alert.body, alert.link, alert.linkLabel);
  if (p.email) {
    if (quiet) {
      await prisma.alertDelivery.create({ data: { createdAt: now(), userId, alertId, channel: "EMAIL", kind: "ALERT", to: user.email, subject: alert.title, body: body.text, mode: emailMode(), status: "HELD" } });
    } else {
      await sendAndStore(userId, { alertId, kind: "ALERT", to: user.email, subject: alert.title, ...body });
    }
  }
  if (p.push) {
    // No browser subscribed yet: the in-app bell still shows the alert; mock mode records one push.
    const targets = subs.length ? subs.map((s) => s.endpoint) : pushMode() === "mock" ? ["mock://browser"] : [];
    for (const endpoint of targets) {
      const status = quiet ? "HELD" : endpoint.startsWith("mock://") ? "SENT" : await pushStatus(endpoint);
      await prisma.alertDelivery.create({ data: { createdAt: now(), userId, alertId, channel: "PUSH", kind: "ALERT", to: endpoint.startsWith("mock://") ? "This browser (mock)" : new URL(endpoint).host, subject: alert.title, body: alert.body, mode: pushMode() === "live" ? "webpush" : "mock", status } });
    }
  }
}

async function pushStatus(endpoint: string) {
  try {
    const r = await sendPush(endpoint);
    if (r.status === 404 || r.status === 410) {
      await prisma.pushSubscription.deleteMany({ where: { endpoint } }); // the browser unsubscribed
      return "FAILED";
    }
    return r.status < 300 ? "SENT" : "FAILED";
  } catch {
    return "FAILED";
  }
}

async function sendAndStore(userId: string, e: { alertId?: string; kind: string; to: string; subject: string; text: string; html: string }) {
  try {
    const sent = await sendEmail({ to: e.to, subject: e.subject, text: e.text, html: e.html });
    return prisma.alertDelivery.create({ data: { createdAt: now(), userId, alertId: e.alertId, channel: "EMAIL", kind: e.kind, to: e.to, subject: e.subject, body: e.text, mode: sent.mode, providerId: sent.id, status: "SENT", events: [{ type: "sent", at: now().toISOString() }] } });
  } catch (err) {
    return prisma.alertDelivery.create({ data: { createdAt: now(), userId, alertId: e.alertId, channel: "EMAIL", kind: e.kind, to: e.to, subject: e.subject, body: e.text, mode: emailMode(), status: "FAILED", events: [{ type: "failed", at: now().toISOString(), error: String(err) }] } });
  }
}

/** Send what was held during quiet hours, once quiet hours are over. */
export async function releaseHeld() {
  const held = await prisma.alertDelivery.findMany({ where: { status: "HELD" }, include: { user: { select: { alertPreference: true } } } });
  let sent = 0;
  for (const d of held) {
    const p = d.user.alertPreference;
    if (p && inQuietHours(dhakaClock(now()), p.quietStart, p.quietEnd)) continue;
    if (d.channel === "EMAIL") {
      const alert = d.alertId ? await prisma.alert.findUnique({ where: { id: d.alertId } }) : null;
      const body = alert ? emailBody(alert.title, alert.body, alert.link, alert.linkLabel) : { text: d.body, html: `<pre>${d.body}</pre>` };
      await prisma.alertDelivery.delete({ where: { id: d.id } });
      await sendAndStore(d.userId, { alertId: d.alertId ?? undefined, kind: d.kind, to: d.to, subject: d.subject, ...body });
    } else {
      await prisma.alertDelivery.update({ where: { id: d.id }, data: { status: "SENT" } });
    }
    sent++;
  }
  return sent;
}

/** Resend webhook (email.delivered / email.opened / email.bounced…): update the delivery found by Resend's email id. */
export async function webhook(rawBody: string, headers: Headers) {
  if (emailMode() === "resend" && !verifyWebhook(headers, rawBody)) throw new ApiError(401, "Invalid webhook signature");
  const event = JSON.parse(rawBody) as { type?: string; data?: { email_id?: string } };
  const id = event.data?.email_id;
  if (!id || !event.type?.startsWith("email.")) return { ignored: true };
  return applyEmailEvent(id, event.type.slice("email.".length));
}

const STATUS_OF: Record<string, string> = { delivered: "DELIVERED", opened: "OPENED", clicked: "OPENED", bounced: "BOUNCED", complained: "BOUNCED", delivery_delayed: "SENT" };

async function applyEmailEvent(providerId: string, type: string) {
  const d = await prisma.alertDelivery.findUnique({ where: { providerId } });
  if (!d) return { ignored: true };
  const events = [...((d.events as { type: string; at: string }[]) ?? []), { type, at: now().toISOString() }];
  await prisma.alertDelivery.update({ where: { id: d.id }, data: { status: STATUS_OF[type] ?? d.status, events } });
  return { updated: d.id, status: STATUS_OF[type] ?? d.status };
}

/** Mock mode only: pretend Resend reported delivered / opened / bounced (to demo the webhook path offline). */
export async function simulateEvent(userId: string, deliveryId: string, type: "delivered" | "opened" | "bounced") {
  if (emailMode() !== "mock") throw new ApiError(400, "Only available in mock email mode");
  const d = await prisma.alertDelivery.findFirst({ where: { id: deliveryId, userId, channel: "EMAIL" } });
  if (!d?.providerId) throw notFound("Email delivery");
  return applyEmailEvent(d.providerId, type);
}

// ── Reading and managing ──

/** Every open alert (dismissed ones are gone) in sections, plus deliveries, preferences and channel modes. */
export async function list(userId: string) {
  const [alerts, deliveries, p, subs] = await Promise.all([
    prisma.alert.findMany({ where: { userId, status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.alertDelivery.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 12 }),
    prefs(userId),
    prisma.pushSubscription.count({ where: { userId } }),
  ]);
  return {
    unread: alerts.filter((a) => !a.readAt).length,
    total: alerts.length,
    // The bell popup's sections: Spending & budget, Bills & cash, Debt, Emergency fund, Goals.
    segments: groupBySegment(alerts.map((a) => ({
      id: a.id, kind: a.kind, kindLabel: KIND_LABEL[a.kind] ?? a.kind, severity: a.severity, title: a.title, body: a.body, link: a.link, linkLabel: a.linkLabel,
      read: Boolean(a.readAt), when: fmtDay(dhakaDay(a.createdAt)),
    }))),
    deliveries: deliveries.map((d) => ({ id: d.id, channel: d.channel, kind: d.kind, to: d.to, subject: d.subject, mode: d.mode, status: d.status, when: fmtDay(dhakaDay(d.createdAt)), canSimulate: d.mode === "mock" && d.channel === "EMAIL" && Boolean(d.providerId) })),
    preferences: {
      dtiPct: p.dtiPct, largeTxMultiple: p.largeTxMultiple, shortageDays: p.shortageDays, fundMonths: p.fundMonths, email: p.email, push: p.push,
      quietStart: p.quietStart, quietEnd: p.quietEnd, weeklyDigest: p.weeklyDigest, mutedKinds: p.mutedKinds,
    },
    // Alert types for the settings form, in the popup's section order, with their section's icon and colour.
    kinds: SEGMENTS.flatMap((s) => s.kinds.map((key) => ({ key, label: KIND_LABEL[key] ?? key, icon: s.icon, tone: s.tone }))),
    channels: { email: emailMode(), push: pushMode(), vapidPublicKey: vapidPublicKey(), subscriptions: subs },
  };
}

export async function unreadCount(userId: string) {
  return prisma.alert.count({ where: { userId, status: "OPEN", readAt: null } });
}

/** Newest unread alert (the service worker shows it after a push wakes it up). */
export async function latest(userId: string) {
  const a = await prisma.alert.findFirst({ where: { userId, status: "OPEN" }, orderBy: { createdAt: "desc" } });
  return a ? { title: a.title, body: a.body, link: a.link } : null;
}

export async function markRead(userId: string, id: string) {
  const a = await prisma.alert.findFirst({ where: { id, userId } });
  if (!a) throw notFound("Alert");
  await prisma.alert.update({ where: { id }, data: { readAt: now() } });
  return { id, read: true };
}

export async function markAllRead(userId: string) {
  const r = await prisma.alert.updateMany({ where: { userId, readAt: null }, data: { readAt: now() } });
  return { marked: r.count };
}

export async function dismiss(userId: string, id: string) {
  const a = await prisma.alert.findFirst({ where: { id, userId } });
  if (!a) throw notFound("Alert");
  await prisma.alert.update({ where: { id }, data: { status: "DISMISSED", readAt: a.readAt ?? now() } });
  return { id, dismissed: true };
}

export async function updatePreferences(userId: string, patch: Partial<{ dtiPct: number; largeTxMultiple: number; shortageDays: number; fundMonths: number; email: boolean; push: boolean; quietStart: string | null; quietEnd: string | null; weeklyDigest: boolean; mutedKinds: string[] }>) {
  await prefs(userId);
  await prisma.alertPreference.update({ where: { userId }, data: patch });
  return (await list(userId)).preferences;
}

export async function subscribePush(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
  return { subscribed: true };
}

export async function unsubscribePush(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  return { subscribed: false };
}

// ── Weekly digest (Friday 09:00) ──

export async function digest(userId: string) {
  const t = today();
  const weekAgo = addDays(t, -7);
  const [user, spent, open, upcoming] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } }),
    tracker.bucketTotal(userId, ["ESSENTIALS", "DISCRETIONARY", "DEBT"], weekAgo, addDays(t, 1)),
    prisma.alert.findMany({ where: { userId, status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 5 }),
    bills.upcoming(userId, 7),
  ]);
  const lines = [
    `Hi ${user.name.split(" ")[0]}, here is your week:`,
    `• Spent ${formatBDT(spent)} in the last 7 days.`,
    `• ${upcoming.count} bill${upcoming.count === 1 ? "" : "s"} due in the next 7 days (${upcoming.totalText}).`,
    open.length ? `• ${open.length} open alert${open.length === 1 ? "" : "s"}: ${open.map((a) => a.title).join("; ")}.` : "• No open risk alerts.",
  ];
  return sendAndStore(userId, {
    kind: "DIGEST", to: user.email, subject: `Your LifeLedger week · ${fmtDay(t)}`,
    text: lines.join("\n"), html: `<div style="font-family:Arial,sans-serif">${lines.map((l) => `<p>${l}</p>`).join("")}</div>`,
  });
}

/** Cron: the digest for everyone who turned it on. */
export async function digestAll() {
  const users = await prisma.alertPreference.findMany({ where: { weeklyDigest: true }, select: { userId: true } });
  for (const u of users) await digest(u.userId);
  return { sent: users.length };
}

/** Open alerts with raw severity, for the insights engine's "Things to Know". */
export async function openAlerts(userId: string) {
  return prisma.alert.findMany({ where: { userId, status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, kind: true, severity: true, title: true, body: true, link: true, linkLabel: true } });
}

