// Accounts rules (pure, unit-tested): what "Continue with Google" does for a given Google profile,
// and the login lockout after too many wrong passwords.

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

/** Whole minutes (rounded up) until a locked account may try again; 0 = not locked. */
export function lockMinutesLeft(lockedUntil: Date | null, at: Date): number {
  if (!lockedUntil || lockedUntil <= at) return 0;
  return Math.ceil((lockedUntil.getTime() - at.getTime()) / 60_000);
}

/**
 * After a wrong password: one more failure. The 5th in a row locks the account for 15 minutes and
 * starts the count again, so after the lock the person gets 5 fresh tries.
 */
export function afterWrongPassword(failedLogins: number, at: Date): { failedLogins: number; lockedUntil: Date | null } {
  const failed = failedLogins + 1;
  if (failed < MAX_FAILED_LOGINS) return { failedLogins: failed, lockedUntil: null };
  return { failedLogins: 0, lockedUntil: new Date(at.getTime() + LOCK_MINUTES * 60_000) };
}

export type AccountRow = { id: string; googleId: string | null };

export type GoogleDecision =
  | { kind: "sign-in"; userId: string } // this Google account is already linked
  | { kind: "link"; userId: string } // an account with the same email exists → link Google to it
  | { kind: "create" } // nobody has this email yet → a new USER account
  | { kind: "reject"; reason: "unverified" | "conflict" };

/**
 * byGoogleId: the account already linked to this Google id (if any).
 * byEmail:    the account that has the Google email (if any).
 *
 * Linking by email is only safe because Google has verified the person owns that mailbox, so an
 * unverified Google email is refused. An email account already linked to a DIFFERENT Google id is refused too.
 */
export function decideGoogleSignIn(
  profile: { googleId: string; emailVerified: boolean },
  byGoogleId: AccountRow | null,
  byEmail: AccountRow | null,
): GoogleDecision {
  if (byGoogleId) return { kind: "sign-in", userId: byGoogleId.id };
  if (!profile.emailVerified) return { kind: "reject", reason: "unverified" };
  if (!byEmail) return { kind: "create" };
  if (byEmail.googleId && byEmail.googleId !== profile.googleId) return { kind: "reject", reason: "conflict" };
  return { kind: "link", userId: byEmail.id };
}
