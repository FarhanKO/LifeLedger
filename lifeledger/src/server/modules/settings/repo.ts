// Settings database queries (Prisma). Private to the settings module.
import { prisma } from "@/server/infra/db";
import type { Display } from "./rules";

export const findUser = (id: string) =>
  prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, phone: true, role: true, lifeStage: true, passwordHash: true, googleId: true, createdAt: true },
  });

export const updateProfile = (id: string, data: { name: string; phone: string | null }) => prisma.user.update({ where: { id }, data });

// A new password also ends every older login (the tokens carry the previous sessionVersion).
export const setPasswordHash = (id: string, passwordHash: string) =>
  prisma.user.update({ where: { id }, data: { passwordHash, sessionVersion: { increment: 1 } } });

export const findPreference = (userId: string) => prisma.userPreference.findUnique({ where: { userId } });

export const savePreference = (userId: string, data: Display) =>
  prisma.userPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data });

/**
 * Everything the user typed in or the app worked out for them, for "Download my data".
 * Left out on purpose: the password hash, the Google id, calendar OAuth tokens and push-subscription
 * keys (secrets, useless outside the app), and cached AI explanations (re-made on demand).
 */
export const exportData = (userId: string) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true, email: true, phone: true, lifeStage: true, createdAt: true,
      preference: true, alertPreference: true,
      wallets: true, walletTransfers: true,
      transactions: { orderBy: { occurredAt: "asc" }, include: { category: { select: { name: true } }, wallet: { select: { name: true } } } },
      categoryRules: true, recurringRules: true, bills: true, bigEvents: true,
      assessments: true, budgets: true, catchUps: true, festivals: true,
      emergencyFund: true, resilience: true, scenarios: true, recoveryPlans: true,
      debts: true, iouContacts: true, iouLoans: true, goals: true,
      taxProfiles: true, investments: true, alerts: true,
      householdMembers: true, remittances: true, lifeEvents: true,
      bookings: true, payments: true, shareGrants: true,
      chatThreads: { include: { messages: true } },
      forumPosts: true, forumReplies: true,
      supportTickets: { include: { messages: true } },
      insightFeedback: true,
    },
  });

/** Transactions for the CSV export, oldest first. */
export const transactionsForCsv = (userId: string) =>
  prisma.transaction.findMany({
    where: { userId },
    orderBy: { occurredAt: "asc" },
    select: { occurredAt: true, type: true, amount: true, description: true, note: true, method: true, category: { select: { name: true } }, wallet: { select: { name: true } } },
  });

export const householdMemberships = (userId: string) => prisma.householdMember.findMany({ where: { userId }, select: { householdId: true, role: true } });

export const countUpcomingSessions = (userId: string, statuses: string[], after: Date) =>
  prisma.booking.count({ where: { userId, status: { in: statuses }, startsAt: { gt: after } } });

/**
 * Deletes the account in one database transaction: first the households the user owns, then the user.
 * Every other row that belongs to the user goes with it (onDelete: Cascade in schema.prisma); forum posts
 * and replies stay for the community but lose their author (onDelete: SetNull). A reply also keeps a copy
 * of the author's name, so that copy is replaced first.
 */
export const deleteAccount = (userId: string, householdIds: string[]) =>
  prisma.$transaction([
    prisma.forumReply.updateMany({ where: { userId }, data: { authorName: "Former member" } }),
    prisma.household.deleteMany({ where: { id: { in: householdIds } } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
