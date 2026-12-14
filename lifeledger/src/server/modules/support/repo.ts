// Help & support database queries (Prisma). Private to the support module.
import type { HelpAudience, Prisma, TicketStatus } from "@/generated/prisma/client";
import { prisma } from "@/server/infra/db";

// ── Articles ──

/** Published articles this audience may read, in Help Center order. */
export const publishedArticles = (audiences: HelpAudience[]) =>
  prisma.helpArticle.findMany({ where: { published: true, audience: { in: audiences } }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });

export const allArticles = () => prisma.helpArticle.findMany({ orderBy: [{ topic: "asc" }, { sortOrder: "asc" }] });

export const articleBySlug = (slug: string) => prisma.helpArticle.findUnique({ where: { slug } });

export const articleById = (id: string) => prisma.helpArticle.findUnique({ where: { id } });

export const createArticle = (data: Prisma.HelpArticleCreateInput) => prisma.helpArticle.create({ data });

export const updateArticle = (id: string, data: Prisma.HelpArticleUpdateInput) => prisma.helpArticle.update({ where: { id }, data });

export const deleteArticle = (id: string) => prisma.helpArticle.delete({ where: { id } });

/** Yes/no counts per article. */
export const voteCounts = (articleIds?: string[]) =>
  prisma.helpVote.groupBy({ by: ["articleId", "helpful"], where: articleIds ? { articleId: { in: articleIds } } : undefined, _count: true });

export const myVote = (articleId: string, userId: string) => prisma.helpVote.findUnique({ where: { articleId_userId: { articleId, userId } } });

export const saveVote = (articleId: string, userId: string, helpful: boolean) =>
  prisma.helpVote.upsert({ where: { articleId_userId: { articleId, userId } }, create: { articleId, userId, helpful }, update: { helpful } });

// ── Tickets ──

const ticketList = { user: { select: { name: true, email: true, role: true } }, _count: { select: { messages: true } } } satisfies Prisma.SupportTicketInclude;

export const ticketsOf = (userId: string) => prisma.supportTicket.findMany({ where: { userId }, include: ticketList, orderBy: { updatedAt: "desc" } });

export const ticketsByStatus = (status?: TicketStatus) => prisma.supportTicket.findMany({ where: { status }, include: ticketList });

export const statusCounts = () => prisma.supportTicket.groupBy({ by: ["status"], _count: true });

export const ticket = (id: string) =>
  prisma.supportTicket.findUnique({
    where: { id },
    include: { user: { select: { name: true, email: true, role: true } }, messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } } },
  });

export const createTicket = (data: Prisma.SupportTicketUncheckedCreateInput) => prisma.supportTicket.create({ data });

export const updateTicket = (id: string, data: Prisma.SupportTicketUpdateInput) => prisma.supportTicket.update({ where: { id }, data });

export const addMessage = (data: Prisma.SupportMessageUncheckedCreateInput) => prisma.supportMessage.create({ data });
