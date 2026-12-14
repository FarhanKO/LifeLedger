// Help & support service (shared common workflow).
// Help Center: articles by topic, search, "Was this helpful?", and article suggestions while someone
// writes a support request. Support tickets: users and counsellors open them; admins answer; each reply
// changes whose turn it is (rules.nextStatus) and the promised reply time follows support hours.
import type { HelpAudience } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { now } from "@/server/core/time";
import type { TokenUser } from "@/server/core/token";
import { sendEmail } from "@/server/infra/email";
import * as repo from "./repo";
import {
  addSupportHours, articleBlocks, CATEGORIES, isOverdue, nextStatus, rankArticles, RESPONSE_HOURS, ticketPriority, ticketRef, TOPICS,
  type Category, type TicketAction, type Topic,
} from "./rules";
import type { ArticleInput, TicketInput } from "./schemas";

/** Which articles a role may read: users and counsellors see their own guides plus the shared ones. */
function audiencesFor(role: string): HelpAudience[] {
  if (role === "ADMIN") return ["ALL", "USER", "COUNSELLOR"];
  return role === "COUNSELLOR" ? ["ALL", "COUNSELLOR"] : ["ALL", "USER"];
}

const dhakaTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const when = (d: Date) => dhakaTime.format(d).replace(",", "");

// ── Help Center ──

type ArticleRow = Awaited<ReturnType<typeof repo.publishedArticles>>[number];
const summaryOf = (a: ArticleRow) => ({ slug: a.slug, topic: a.topic, title: a.title, summary: a.summary });

/** The Help Center: topics with their articles, or search results when `q` is given. */
export async function helpCenter(role: string, f: { q?: string; topic?: Topic } = {}) {
  const all = await repo.publishedArticles(audiencesFor(role));
  const inTopic = f.topic ? all.filter((a) => a.topic === f.topic) : all;
  const results = f.q ? rankArticles(inTopic, f.q) : inTopic;
  const topics = TOPICS.map((topic) => ({ topic, count: all.filter((a) => a.topic === topic).length })).filter((t) => t.count > 0);
  return { q: f.q ?? "", topic: f.topic ?? null, topics, total: all.length, articles: results.map(summaryOf) };
}

/** Up to 3 articles that may already answer what someone is typing into a support request. */
export async function suggest(role: string, text: string) {
  const all = await repo.publishedArticles(audiencesFor(role));
  return rankArticles(all, text, 3).map(summaryOf);
}

/** One article: its text as blocks, my "helpful" answer, the counts, and other articles on the topic. */
export async function article(user: TokenUser, slug: string) {
  const a = await repo.articleBySlug(slug);
  if (!a || !a.published || !audiencesFor(user.role).includes(a.audience)) throw notFound("Article");
  const [mine, counts, sameAudience] = await Promise.all([repo.myVote(a.id, user.id), repo.voteCounts([a.id]), repo.publishedArticles(audiencesFor(user.role))]);
  const count = (helpful: boolean) => counts.find((c) => c.helpful === helpful)?._count ?? 0;
  return {
    ...summaryOf(a),
    blocks: articleBlocks(a.body),
    linkHref: a.linkHref,
    updated: a.updatedAt.toISOString().slice(0, 10),
    myVote: mine ? mine.helpful : null,
    helpfulYes: count(true),
    helpfulNo: count(false),
    related: sameAudience.filter((r) => r.topic === a.topic && r.id !== a.id).slice(0, 4).map(summaryOf),
  };
}

/** Saves (or changes) my "Was this helpful?" answer. */
export async function vote(user: TokenUser, slug: string, helpful: boolean) {
  const a = await repo.articleBySlug(slug);
  if (!a || !a.published || !audiencesFor(user.role).includes(a.audience)) throw notFound("Article");
  await repo.saveVote(a.id, user.id, helpful);
  return { slug, helpful };
}

// ── Admin: article manager ──

/** Every article (drafts too) with its helpful counts, for /admin/help. */
export async function adminArticles() {
  const [rows, counts] = await Promise.all([repo.allArticles(), repo.voteCounts()]);
  const count = (id: string, helpful: boolean) => counts.find((c) => c.articleId === id && c.helpful === helpful)?._count ?? 0;
  return rows.map((a) => ({
    id: a.id, slug: a.slug, topic: a.topic, title: a.title, summary: a.summary, body: a.body, keywords: a.keywords,
    audience: a.audience, linkHref: a.linkHref, sortOrder: a.sortOrder, published: a.published,
    helpfulYes: count(a.id, true), helpfulNo: count(a.id, false), updated: a.updatedAt.toISOString().slice(0, 10),
  }));
}

async function slugFree(slug: string, exceptId?: string) {
  const found = await repo.articleBySlug(slug);
  if (found && found.id !== exceptId) throw new ApiError(409, `Another article already uses the address /help/${slug}`);
}

export async function createArticle(input: ArticleInput) {
  await slugFree(input.slug);
  return repo.createArticle({ ...input, createdAt: now(), updatedAt: now() }); // the app clock (SIM_TIME in demos)
}

export async function updateArticle(id: string, input: Partial<ArticleInput>) {
  if (!(await repo.articleById(id))) throw notFound("Article");
  if (input.slug) await slugFree(input.slug, id);
  return repo.updateArticle(id, { ...input, updatedAt: now() });
}

export async function deleteArticle(id: string) {
  if (!(await repo.articleById(id))) throw notFound("Article");
  await repo.deleteArticle(id);
  return { deleted: id };
}

// ── Support tickets ──

type TicketRow = Awaited<ReturnType<typeof repo.ticketsOf>>[number];

function ticketSummary(t: TicketRow) {
  return {
    id: t.id, ref: ticketRef(t.number), subject: t.subject, category: t.category, categoryLabel: CATEGORIES[t.category as Category] ?? t.category,
    status: t.status, priority: t.priority, messages: t._count.messages,
    requester: { name: t.user.name, email: t.user.email, role: t.user.role },
    opened: when(t.createdAt), lastActivity: when(t.updatedAt),
    responseDue: when(t.responseDueAt), overdue: isOverdue(t.status, t.responseDueAt, now()),
  };
}

/** My requests, latest activity first. */
export async function myTickets(userId: string) {
  return (await repo.ticketsOf(userId)).map(ticketSummary);
}

/** Opens a request: priority from the category and wording, a promised reply time, and the first message. */
export async function openTicket(user: TokenUser, input: TicketInput) {
  const at = now();
  const priority = ticketPriority(input.category, `${input.subject} ${input.message}`);
  const t = await repo.createTicket({
    userId: user.id, category: input.category, subject: input.subject, priority,
    responseDueAt: addSupportHours(at, RESPONSE_HOURS[priority]), createdAt: at, updatedAt: at,
  });
  await repo.addMessage({ ticketId: t.id, authorId: user.id, fromStaff: false, body: input.message, createdAt: at });
  return { id: t.id, ref: ticketRef(t.number), priority, responseDue: when(t.responseDueAt) };
}

/** A ticket with all messages. Only its owner and admins can open it (others get 404, not 403). */
export async function ticket(user: TokenUser, id: string) {
  const t = await repo.ticket(id);
  if (!t || (t.userId !== user.id && user.role !== "ADMIN")) throw notFound("Ticket");
  return {
    ...ticketSummary({ ...t, _count: { messages: t.messages.length } }),
    mine: t.userId === user.id,
    closed: t.closedAt ? when(t.closedAt) : null,
    thread: t.messages.map((m) => ({
      id: m.id, fromStaff: m.fromStaff, author: m.fromStaff ? "LifeLedger Support" : m.author.name, body: m.body, at: when(m.createdAt),
    })),
  };
}

function apply(status: "OPEN" | "ANSWERED" | "CLOSED", action: TicketAction) {
  const next = nextStatus(status, action);
  if (typeof next !== "string") throw new ApiError(409, next.error);
  return next;
}

/**
 * Adds a message. From the person: support's turn again, with a fresh promised reply time.
 * From an admin: the person's turn; the first staff reply is recorded and the person gets an email.
 */
export async function reply(user: TokenUser, id: string, body: string) {
  const t = await repo.ticket(id);
  const staff = user.role === "ADMIN";
  if (!t || (t.userId !== user.id && !staff)) throw notFound("Ticket");
  const status = apply(t.status, staff ? "staff-reply" : "user-reply");
  const at = now();
  await repo.addMessage({ ticketId: id, authorId: user.id, fromStaff: staff, body, createdAt: at });
  await repo.updateTicket(id, {
    status, updatedAt: at, closedAt: null,
    ...(staff ? { firstResponseAt: t.firstResponseAt ?? at } : { responseDueAt: addSupportHours(at, RESPONSE_HOURS[t.priority]) }),
  });
  if (staff) await emailReply(t.user, ticketRef(t.number), t.subject, body, id);
  return { id, status };
}

/** Tell the person support has replied. An email failure never blocks the reply (it is already saved). */
async function emailReply(to: { name: string; email: string }, ref: string, subject: string, body: string, id: string) {
  const link = `${process.env.APP_URL ?? ""}/support/${id}`;
  const text = `Hi ${to.name.split(" ")[0]},\n\nLifeLedger Support replied to your request ${ref} “${subject}”:\n\n${body}\n\nReply or close it here: ${link}`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const html = `<p>Hi ${esc(to.name.split(" ")[0])},</p><p>LifeLedger Support replied to your request <b>${ref}</b> “${esc(subject)}”:</p><blockquote>${esc(body).replace(/\n/g, "<br>")}</blockquote><p><a href="${link}">Reply or close it</a></p>`;
  try {
    await sendEmail({ to: to.email, subject: `[${ref}] ${subject}`, text, html });
  } catch (err) {
    console.error(`Support reply email for ${ref} not sent:`, err);
  }
}

/** Close (owner or admin) or reopen (owner or admin) a ticket. */
export async function setStatus(user: TokenUser, id: string, action: "close" | "reopen") {
  const t = await repo.ticket(id);
  if (!t || (t.userId !== user.id && user.role !== "ADMIN")) throw notFound("Ticket");
  const status = apply(t.status, action);
  const at = now();
  await repo.updateTicket(id, {
    status, updatedAt: at, closedAt: status === "CLOSED" ? at : null,
    ...(action === "reopen" ? { responseDueAt: addSupportHours(at, RESPONSE_HOURS[t.priority]) } : {}),
  });
  return { id, status };
}

/** The admin queue: HIGH priority first, then the earliest promised reply; plus counts per status. */
export async function queue(status?: "OPEN" | "ANSWERED" | "CLOSED") {
  const [rows, counts] = await Promise.all([repo.ticketsByStatus(status), repo.statusCounts()]);
  const sorted = [...rows].sort(
    (a, b) => Number(b.priority === "HIGH") - Number(a.priority === "HIGH") || a.responseDueAt.getTime() - b.responseDueAt.getTime(),
  );
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const tickets = sorted.map(ticketSummary);
  return { counts: { OPEN: count("OPEN"), ANSWERED: count("ANSWERED"), CLOSED: count("CLOSED") }, overdue: tickets.filter((t) => t.overdue).length, tickets };
}
