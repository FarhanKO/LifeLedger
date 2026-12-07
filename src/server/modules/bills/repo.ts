// Bills database queries (Prisma). Private to the bills module.
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/infra/db";

export const billInclude = {
  wallet: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, icon: true, bucket: true } },
} satisfies Prisma.BillInclude;

export type BillWithRelations = Prisma.BillGetPayload<{ include: typeof billInclude }>;

export const findBills = (userId: string, onlyActive = false) =>
  prisma.bill.findMany({
    where: { userId, ...(onlyActive ? { active: true } : {}) },
    include: billInclude,
    orderBy: [{ dueDay: "asc" }, { name: "asc" }],
  });

export const findBill = (userId: string, id: string) => prisma.bill.findFirst({ where: { id, userId }, include: billInclude });

/** Payments for these bills whose due date is in [from, to). */
export const findPayments = (billIds: string[], from: Date, to: Date) =>
  prisma.billPayment.findMany({ where: { billId: { in: billIds }, dueOn: { gte: from, lt: to } } });

export const findPayment = (billId: string, dueOn: Date) =>
  prisma.billPayment.findUnique({ where: { billId_dueOn: { billId, dueOn } } });

export const findEvents = (userId: string) => prisma.bigEvent.findMany({ where: { userId }, orderBy: { eventOn: "asc" } });

export const findEventsBetween = (userId: string, from: Date, to: Date) =>
  prisma.bigEvent.findMany({ where: { userId, eventOn: { gte: from, lt: to } }, orderBy: { eventOn: "asc" } });

export const findEvent = (userId: string, id: string) => prisma.bigEvent.findFirst({ where: { id, userId } });

export const findLink = (userId: string) => prisma.calendarLink.findUnique({ where: { userId } });

export const countSynced = async (userId: string) => {
  const [bills, events] = await Promise.all([
    prisma.bill.count({ where: { userId, active: true, calendarEventId: { not: null } } }),
    prisma.bigEvent.count({ where: { userId, calendarEventId: { not: null } } }),
  ]);
  return { bills, events };
};
