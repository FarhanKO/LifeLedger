// Settings service (shared common workflow): profile, password, display & language, "Download my data"
// and "Delete my account". Alert settings live in the alerts module; the Settings page shows them too.
import bcrypt from "bcryptjs";
import { ApiError } from "@/server/core/http";
import { toTaka } from "@/server/core/money";
import { now, today, ymd } from "@/server/core/time";
import { signToken } from "@/server/core/token";
import * as repo from "./repo";
import {
  deletionProblem, displayFrom, exportFileName, householdsToDelete, OPEN_BOOKING, passwordChangeProblem, START_PAGES, transactionsCsv,
} from "./rules";
import type { DeleteAccountInput, DisplayInput, PasswordInput, ProfileInput } from "./schemas";

async function requireAccount(userId: string) {
  const user = await repo.findUser(userId);
  if (!user) throw new ApiError(404, "Account not found");
  return user;
}

/** Everything the Settings page shows (never the password hash itself). */
export async function overview(userId: string) {
  const [user, pref] = await Promise.all([requireAccount(userId), repo.findPreference(userId)]);
  return {
    profile: {
      name: user.name, email: user.email, phone: user.phone ?? "", lifeStage: user.lifeStage, role: user.role,
      memberSince: ymd(user.createdAt), hasPassword: Boolean(user.passwordHash), googleLinked: Boolean(user.googleId),
    },
    display: displayFrom(pref),
    startPages: START_PAGES,
  };
}

/** Display & language for the app shell (layout.tsx reads this on every page). */
export async function display(userId: string) {
  return displayFrom(await repo.findPreference(userId));
}

/** Where "Log in" sends a USER (their chosen start page, Dashboard by default). */
export async function startPageFor(userId: string) {
  return (await display(userId)).startPage;
}

/** Saves name and phone. The session token carries the name, so a fresh token is returned with it. */
export async function updateProfile(userId: string, input: ProfileInput) {
  const user = await repo.updateProfile(userId, input);
  const token = await signToken({ id: user.id, role: user.role, name: user.name, version: user.sessionVersion });
  return { profile: { name: user.name, phone: user.phone ?? "" }, token };
}

export async function changePassword(userId: string, input: PasswordInput) {
  const user = await requireAccount(userId);
  const currentCorrect = Boolean(user.passwordHash && input.current && (await bcrypt.compare(input.current, user.passwordHash)));
  const problem = passwordChangeProblem({ hasPassword: Boolean(user.passwordHash), currentCorrect, current: input.current, next: input.next });
  if (problem) throw new ApiError(400, problem);
  // Saving the password also adds 1 to sessionVersion, which logs out every other device. This browser
  // gets a fresh token (the route sets it as the cookie) so the person stays logged in here.
  const saved = await repo.setPasswordHash(userId, await bcrypt.hash(input.next, 10));
  const token = await signToken({ id: saved.id, role: saved.role, name: saved.name, version: saved.sessionVersion });
  return { changed: true, hadPassword: Boolean(user.passwordHash), token };
}

export async function saveDisplay(userId: string, input: DisplayInput) {
  return displayFrom(await repo.savePreference(userId, displayFrom(input)));
}

/** "Download my data" as JSON. Amounts are paisa in the database; the file shows them in taka. */
export async function exportJson(userId: string) {
  const data = await repo.exportData(userId);
  if (!data) throw new ApiError(404, "Account not found");
  const file = { exportedAt: now().toISOString(), app: "LifeLedger", amountsIn: "BDT (taka)", account: data };
  const body = JSON.stringify(file, (_key, value) => (typeof value === "bigint" ? toTaka(value) : value), 2);
  return { fileName: exportFileName("data", ymd(today())), contentType: "application/json", body };
}

/** Every transaction as a CSV file that opens in Excel or Google Sheets. */
export async function exportCsv(userId: string) {
  const rows = await repo.transactionsForCsv(userId);
  const body = transactionsCsv(
    rows.map((t) => ({
      date: ymd(t.occurredAt), type: t.type, amountTaka: toTaka(t.amount), category: t.category.name,
      wallet: t.wallet.name, description: t.description, note: t.note, method: t.method,
    })),
  );
  return { fileName: exportFileName("transactions", ymd(today())), contentType: "text/csv; charset=utf-8", body: `﻿${body}` }; // BOM: Excel reads UTF-8 (৳, Bangla)
}

/** Deletes the account and everything in it. The route then clears the session cookie. */
export async function deleteAccount(userId: string, input: DeleteAccountInput) {
  const user = await requireAccount(userId);
  const [passwordCorrect, upcomingSessions, memberships] = await Promise.all([
    user.passwordHash && input.password ? bcrypt.compare(input.password, user.passwordHash) : Promise.resolve(false),
    repo.countUpcomingSessions(userId, OPEN_BOOKING, now()),
    repo.householdMemberships(userId),
  ]);
  const problem = deletionProblem({ confirm: input.confirm, hasPassword: Boolean(user.passwordHash), passwordCorrect, upcomingSessions });
  if (problem) throw new ApiError(400, problem);
  await repo.deleteAccount(userId, householdsToDelete(memberships));
  return { deleted: true };
}
