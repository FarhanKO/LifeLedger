// Accounts database queries (Prisma). Private to the accounts module.
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/infra/db";

export const findByEmail = (email: string) => prisma.user.findUnique({ where: { email } });

export const findByGoogleId = (googleId: string) => prisma.user.findUnique({ where: { googleId } });

export const findById = (id: string) => prisma.user.findUnique({ where: { id } });

export const createUser = (data: Prisma.UserCreateInput) => prisma.user.create({ data });

export const linkGoogle = (id: string, googleId: string) => prisma.user.update({ where: { id }, data: { googleId } });

/** Saves the wrong-password count (and the lock end, on the 5th in a row). */
export const saveFailedLogins = (id: string, data: { failedLogins: number; lockedUntil: Date | null }) => prisma.user.update({ where: { id }, data });
