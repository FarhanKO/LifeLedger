import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { callWindow, canMove, earnings, feeSplit, meetUrl, newAverage, refundFor, tranIdFor } from "./rules";

const session = new Date("2026-11-10T13:00:00Z"); // Tue 10 Nov, 7 PM Dhaka
const hoursBefore = (h: number) => new Date(session.getTime() - h * 3_600_000);

describe("booking status flow", () => {
  it("moves Pending → Awaiting payment → Confirmed → Completed", () => {
    expect(canMove("PENDING", "AWAITING_PAYMENT")).toBe(true);
    expect(canMove("AWAITING_PAYMENT", "CONFIRMED")).toBe(true);
    expect(canMove("CONFIRMED", "COMPLETED")).toBe(true);
  });
  it("refuses jumps and changes to finished bookings", () => {
    expect(canMove("PENDING", "CONFIRMED")).toBe(false);
    expect(canMove("COMPLETED", "CANCELLED")).toBe(false);
    expect(canMove("CANCELLED", "PENDING")).toBe(false);
  });
});

describe("12-hour refund rule", () => {
  const fee = toPaisa(1500);
  it("refunds in full at least 12 hours before", () => {
    expect(refundFor(true, fee, session, hoursBefore(13))).toBe(fee);
    expect(refundFor(true, fee, session, hoursBefore(12))).toBe(fee);
  });
  it("refunds nothing later than that, and nothing if unpaid", () => {
    expect(refundFor(true, fee, session, hoursBefore(11))).toBe(0n);
    expect(refundFor(false, fee, session, hoursBefore(48))).toBe(0n);
  });
});

describe("ratings", () => {
  it("recalculates the average from all reviews (stored × 10)", () => {
    expect(newAverage(0, 0, 4)).toBe(40);
    expect(newAverage(40, 1, 5)).toBe(45); // (4 + 5) / 2 = 4.5
    expect(newAverage(49, 128, 5)).toBe(49);
  });
  it("makes a traceable transaction id", () => {
    expect(tranIdFor("ckbooking123456", new Date(0))).toBe("LL0123456");
  });
});

describe("counsellor earnings", () => {
  it("a ৳1,500 fee with a 10% commission pays the counsellor ৳1,350", () => {
    expect(feeSplit(toPaisa(1500), 10)).toEqual({ commission: toPaisa(150), net: toPaisa(1350) });
  });
  it("totals every paid session; a refunded one earns nothing", () => {
    const e = earnings([
      { amount: toPaisa(1500), commissionPct: 10, refunded: false },
      { amount: toPaisa(1200), commissionPct: 12, refunded: false },
      { amount: toPaisa(1500), commissionPct: 10, refunded: true },
    ]);
    expect(e).toEqual({ gross: toPaisa(2700), commission: toPaisa(294), net: toPaisa(2406), refunded: toPaisa(1500), sessions: 2 });
  });
  it("a counsellor's own cancellation always refunds the user in full", () => {
    expect(refundFor(true, toPaisa(1500), session, hoursBefore(2), true)).toBe(toPaisa(1500));
  });
});

describe("call window (only the counsellor starts the call, and only around the session)", () => {
  const min = (m: number) => new Date(session.getTime() + m * 60_000);
  it("is closed until 15 minutes before the start", () => {
    expect(callWindow(session, 45, min(-60))).toBe("early");
    expect(callWindow(session, 45, min(-16))).toBe("early");
  });
  it("is open from 15 minutes before until the session's time is over", () => {
    expect(callWindow(session, 45, min(-15))).toBe("open");
    expect(callWindow(session, 45, min(0))).toBe("open");
    expect(callWindow(session, 45, min(44))).toBe("open");
  });
  it("is over once the booked minutes have passed", () => {
    expect(callWindow(session, 45, min(45))).toBe("ended");
    expect(callWindow(session, 30, min(31))).toBe("ended");
  });
});

describe("Google Meet links", () => {
  it("turns what people paste into a full https link", () => {
    expect(meetUrl("meet.google.com/abc-defg-hij")).toBe("https://meet.google.com/abc-defg-hij");
    expect(meetUrl(" https://meet.google.com/ABC-DEFG-HIJ?authuser=0 ")).toBe("https://meet.google.com/abc-defg-hij");
  });
  it("refuses anything that is not a Meet room", () => {
    expect(meetUrl("https://meet.google.com/new")).toBeNull();
    expect(meetUrl("https://evil.example/meet.google.com/abc-defg-hij")).toBeNull();
    expect(meetUrl("https://meet.google.com.evil.example/abc-defg-hij")).toBeNull();
    expect(meetUrl("")).toBeNull();
    expect(meetUrl(null)).toBeNull();
  });
});
