// Tracker database queries (Prisma). Private to the tracker module: other modules call service.ts.
import { prisma } from "@/server/infra/db";
import type { Prisma } from "@/generated/prisma/client";

/** Relations we always load with a transaction so the API can show names and icons. */
export const txInclude = {
  category: { select: { id: true, name: true, icon: true } },
  wallet: { select: { id: true, name: true } },
  billPayment: { select: { billId: true } },
} satisfies Prisma.TransactionInclude;

export type TxWithRelations = Prisma.TransactionGetPayload<{ include: typeof txInclude }>;

/** The user's spendable wallets. "Household tab" wallets are left out: they track what housemates owe, not cash. */
export const findWallets = (userId: string) =>
  prisma.wallet.findMany({ where: { userId, type: { not: "HOUSEHOLD" }, closedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });

export const findWallet = (userId: string, id: string) => prisma.wallet.findFirst({ where: { id, userId } });

export const findWalletByName = (userId: string, name: string) =>
  prisma.wallet.findFirst({ where: { userId, name: { equals: name, mode: "insensitive" }, closedAt: null } });

/** Another open wallet with this name and these last digits (the same account added twice). */
export const findWalletByAccount = (userId: string, name: string, mask: string | null) =>
  prisma.wallet.findFirst({ where: { userId, name: { equals: name, mode: "insensitive" }, mask, closedAt: null } });

export const findCategories = () => prisma.category.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] });

export const findCategory = (id: string) => prisma.category.findUnique({ where: { id } });

export const findCategoryByName = (name: string) => prisma.category.findUnique({ where: { name } });

/** The user's learned rules, with the category name the categoriser needs. */
export const findRules = (userId: string) =>
  prisma.categoryRule.findMany({
    where: { userId },
    include: { category: { select: { id: true, name: true, icon: true, bucket: true } } },
    orderBy: { updatedAt: "desc" },
  });

export const findRule = (userId: string, id: string) => prisma.categoryRule.findFirst({ where: { id, userId } });

export const findTransactions = (where: Prisma.TransactionWhereInput, take: number, skip = 0) =>
  prisma.transaction.findMany({ where, include: txInclude, orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }, { id: "desc" }], take, skip });

export const countTransactions = (where: Prisma.TransactionWhereInput) => prisma.transaction.count({ where });

export const findTransaction = (userId: string, id: string) =>
  prisma.transaction.findFirst({ where: { id, userId }, include: txInclude });

/** Just the fields the monthly summary needs. */
export const findMonthRows = (userId: string, from: Date, to: Date) =>
  prisma.transaction.findMany({
    where: { userId, occurredAt: { gte: from, lt: to } },
    select: { type: true, bucket: true, amount: true },
  });

// ── CSV import: what a statement could repeat ──

/** Which of these statement lines are already tied to an entry in this wallet. */
export async function findStatementRefs(walletId: string, keys: string[]): Promise<Set<string>> {
  const rows = await prisma.transaction.findMany({ where: { walletId, statementRef: { in: keys } }, select: { statementRef: true } });
  return new Set(rows.map((r) => r.statementRef ?? ""));
}

/** What a duplicate check needs about an entry: the usual relations plus whether a debt/IOU/goal payment uses it. */
const entryLinks = {
  ...txInclude,
  debtPayment: { select: { id: true } },
  iouPayment: { select: { id: true } },
  goalContrib: { select: { id: true } },
} satisfies Prisma.TransactionInclude;
export type EntryWithLinks = Prisma.TransactionGetPayload<{ include: typeof entryLinks }>;

/** The user's entries in a time window (optionally only with these amounts), oldest first. Household tabs are left out. */
export const findEntriesBetween = (userId: string, from: Date, to: Date, amounts?: bigint[]) =>
  prisma.transaction.findMany({
    where: { userId, occurredAt: { gte: from, lt: to }, ...(amounts && { amount: { in: amounts } }), wallet: { type: { not: "HOUSEHOLD" } } },
    include: entryLinks,
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });

export const findEntriesByIds = (userId: string, ids: string[]) =>
  prisma.transaction.findMany({ where: { userId, id: { in: ids } }, include: entryLinks });

/** Pairs the user marked "keep both". */
export async function findKeptPairs(userId: string): Promise<Set<string>> {
  const rows = await prisma.duplicateReview.findMany({ where: { userId }, select: { pairKey: true } });
  return new Set(rows.map((r) => r.pairKey));
}

/** Transfers into or out of one wallet in a time window. */
export const findTransfersBetween = (userId: string, walletId: string, from: Date, to: Date) =>
  prisma.walletTransfer.findMany({
    where: { userId, occurredAt: { gte: from, lt: to }, OR: [{ fromWalletId: walletId }, { toWalletId: walletId }] },
    include: { fromWallet: { select: { name: true } }, toWallet: { select: { name: true } } },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });

export const findDueRecurring = (asOf: Date) =>
  prisma.recurringRule.findMany({ where: { active: true, nextRunOn: { lte: asOf } }, include: { wallet: true } });

/** Next date a recurring income is expected (used by the bills balance check). */
export const findNextIncomeRule = (userId: string, after: Date) =>
  prisma.recurringRule.findFirst({
    where: { userId, active: true, type: "INCOME", nextRunOn: { gt: after } },
    orderBy: { nextRunOn: "asc" },
  });
