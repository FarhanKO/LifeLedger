import { describe, expect, it } from "vitest";
import { afterWrongPassword, decideGoogleSignIn, lockMinutesLeft } from "./rules";

const verified = { googleId: "g-1", emailVerified: true };

describe("decideGoogleSignIn", () => {
  it("signs in the account already linked to this Google id", () => {
    expect(decideGoogleSignIn(verified, { id: "u1", googleId: "g-1" }, null)).toEqual({ kind: "sign-in", userId: "u1" });
  });

  it("links Google to an existing email-and-password account", () => {
    expect(decideGoogleSignIn(verified, null, { id: "u2", googleId: null })).toEqual({ kind: "link", userId: "u2" });
  });

  it("creates a new account when nobody has the email", () => {
    expect(decideGoogleSignIn(verified, null, null)).toEqual({ kind: "create" });
  });

  it("refuses an unverified Google email (it could belong to someone else)", () => {
    const unverified = { googleId: "g-1", emailVerified: false };
    expect(decideGoogleSignIn(unverified, null, { id: "u2", googleId: null })).toEqual({ kind: "reject", reason: "unverified" });
    expect(decideGoogleSignIn(unverified, null, null)).toEqual({ kind: "reject", reason: "unverified" });
  });

  it("refuses when the email account is linked to a different Google account", () => {
    expect(decideGoogleSignIn(verified, null, { id: "u2", googleId: "g-other" })).toEqual({ kind: "reject", reason: "conflict" });
  });

  it("an already linked account still signs in even if Google now reports the email unverified", () => {
    expect(decideGoogleSignIn({ googleId: "g-1", emailVerified: false }, { id: "u1", googleId: "g-1" }, null)).toEqual({ kind: "sign-in", userId: "u1" });
  });
});

describe("login lockout", () => {
  const at = new Date("2026-12-16T10:00:00Z");

  it("counts wrong passwords and locks for 15 minutes on the 5th, then starts the count again", () => {
    expect(afterWrongPassword(0, at)).toEqual({ failedLogins: 1, lockedUntil: null });
    expect(afterWrongPassword(3, at)).toEqual({ failedLogins: 4, lockedUntil: null });
    expect(afterWrongPassword(4, at)).toEqual({ failedLogins: 0, lockedUntil: new Date("2026-12-16T10:15:00Z") });
  });

  it("says how many minutes are left, rounded up, and 0 once the lock has ended", () => {
    const until = new Date("2026-12-16T10:15:00Z");
    expect(lockMinutesLeft(until, at)).toBe(15);
    expect(lockMinutesLeft(until, new Date("2026-12-16T10:14:30Z"))).toBe(1);
    expect(lockMinutesLeft(until, until)).toBe(0);
    expect(lockMinutesLeft(null, at)).toBe(0);
  });
});
