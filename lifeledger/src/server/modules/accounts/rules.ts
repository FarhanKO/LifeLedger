// Accounts rules (pure, unit-tested): what "Continue with Google" does for a given Google profile.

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
