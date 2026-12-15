// Session tokens: a login works, the Google Calendar OAuth `state` (same secret, role CALENDAR_STATE) does not.
import { describe, expect, it } from "vitest";
import { readSignedToken, signToken, verifyToken } from "./token";

describe("verifyToken", () => {
  it("accepts a login token for a real role", async () => {
    const token = await signToken({ id: "u1", role: "USER", name: "Rafi" });
    expect(await verifyToken(token)).toEqual({ id: "u1", role: "USER", name: "Rafi", version: 0 });
  });

  it("refuses the calendar state token as a login, but the OAuth callback can still read it", async () => {
    const state = await signToken({ id: "u1", role: "CALENDAR_STATE", name: "calendar" });
    expect(await verifyToken(state)).toBeNull();
    expect((await readSignedToken(state))?.role).toBe("CALENDAR_STATE");
  });

  it("refuses missing and forged tokens", async () => {
    expect(await verifyToken(undefined)).toBeNull();
    const token = await signToken({ id: "u1", role: "ADMIN", name: "Admin" });
    expect(await verifyToken(token.slice(0, -2) + "xx")).toBeNull();
  });
});
