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
  prisma.wallet.findMany({ where: { userId, type: { not: "HOUSEHOLD" } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });

export const findWallet = (userId: string, id: string) => prisma.wallet.findFirst({ where: { id, userId } });

export const findWalletByName = (userId: string, name: string) =>
  prisma.wallet.findFirst({ where: { userId, name: { equals: name, mode: "insensitive" } } });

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

export const findTransactions = (where: Prisma.TransactionWhereInput, take: number) =>
  prisma.transaction.findMany({ where, include: txInclude, orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }], take });

export const countTransactions = (where: Prisma.TransactionWhereInput) => prisma.transaction.count({ where });

export const findTransaction = (userId: string, id: string) =>
  prisma.transaction.findFirst({ where: { id, userId }, include: txInclude });

/** Just the fields the monthly summary needs. */
export const findMonthRows = (userId: string, from: Date, to: Date) =>
  prisma.transaction.findMany({
    where: { userId, occurredAt: { gte: from, lt: to } },
    select: { type: true, bucket: true, amount: true },
  });

/** Which of these duplicate-keys already exist for the user (CSV duplicate detection). */
export async function findExistingKeys(userId: string, keys: string[]): Promise<Set<string>> {
  const rows = await prisma.transaction.findMany({ where: { userId, dedupeKey: { in: keys } }, select: { dedupeKey: true } });
  return new Set(rows.map((r) => r.dedupeKey));
}

export const findDueRecurring = (asOf: Date) =>
  prisma.recurringRule.findMany({ where: { active: true, nextRunOn: { lte: asOf } }, include: { wallet: true } });

/** Next date a recurring income is expected (used by the bills balance check). */
export const findNextIncomeRule = (userId: string, after: Date) =>
  prisma.recurringRule.findFirst({
    where: { userId, active: true, type: "INCOME", nextRunOn: { gt: after } },
    orderBy: { nextRunOn: "asc" },
  });
