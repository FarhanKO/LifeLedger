import { describe, expect, it } from "vitest";
import { decideGoogleSignIn } from "./rules";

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
