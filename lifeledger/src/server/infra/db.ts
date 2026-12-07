// One shared Prisma client for the whole app (Prisma 7 talks to Postgres through the pg adapter).
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// In dev, Next.js reloads modules on every change; reuse the client instead of opening new pools.
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** Type of the client inside prisma.$transaction(async (tx) => …). */
export type Db = Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;
