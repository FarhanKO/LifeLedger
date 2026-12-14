import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { budgetOverrun, cashShortage, debtBurden, goalBehind, groupBySegment, inQuietHours, largeTransaction, lowFund, segmentOf } from "./rules";

const tk = (n: number) => toPaisa(n);

describe("risk detectors", () => {
  it("projected budget overrun: fixed lines at plan, day-to-day spending at its pace", () => {
    // ৳20,000 of fixed lines + ৳3,000 day-to-day in 9 days → 20,000 + 10,000 = ৳30,000: on plan, no alert.
    expect(budgetOverrun({ planned: tk(30000), spent: tk(23000), fixed: tk(20000), daily: tk(3000), dayOfMonth: 9, daysInMonth: 30, month: "2026-11" })).toBeNull();
    // ৳4,500 day-to-day in 9 days → 20,000 + 15,000 = ৳35,000.
    expect(budgetOverrun({ planned: tk(30000), spent: tk(24500), fixed: tk(20000), daily: tk(4500), dayOfMonth: 9, daysInMonth: 30, month: "2026-11" }))
      .toMatchObject({ severity: "WARNING", body: "At this pace you'll spend about ৳35,000 against a ৳30,000 plan (৳5,000 over)." });
    expect(budgetOverrun({ planned: tk(30000), spent: tk(31000), fixed: tk(20000), daily: tk(11000), dayOfMonth: 20, daysInMonth: 30, month: "2026-11" })).toMatchObject({ severity: "CRITICAL" });
  });

  it("cash shortage: bills in the next 7 days exceed the balance", () => {
    expect(cashShortage({ billsDue: tk(9000), available: tk(5000), days: 7, day: "2026-11-09" })).toMatchObject({ kind: "CASH_SHORTAGE", severity: "CRITICAL" });
    expect(cashShortage({ billsDue: tk(9000), available: tk(27110), days: 7, day: "2026-11-09" })).toBeNull();
  });

  it("debt-to-income above 40%", () => {
    expect(debtBurden({ installments: tk(4500), income: tk(45000), thresholdPct: 40, month: "2026-11" })).toBeNull();
    expect(debtBurden({ installments: tk(20000), income: tk(45000), thresholdPct: 40, month: "2026-11" })).toMatchObject({ severity: "WARNING" });
  });

  it("emergency fund below one month of essentials", () => {
    expect(lowFund({ saved: tk(20000), essentials: tk(25000), months: 1, month: "2026-11" })).toMatchObject({ severity: "CRITICAL" });
    expect(lowFund({ saved: tk(112000), essentials: tk(25000), months: 1, month: "2026-11" })).toBeNull();
  });

  it("a transaction over 3× the category average", () => {
    expect(largeTransaction({ amount: tk(9000), average: tk(2000), multiple: 3, category: "Eating out", description: "Party", txId: "t1" })).toMatchObject({ kind: "LARGE_TX" });
    expect(largeTransaction({ amount: tk(5000), average: tk(2000), multiple: 3, category: "Eating out", description: "Dinner", txId: "t2" })).toBeNull();
  });

  it("a goal more than 10% behind its schedule", () => {
    expect(goalBehind({ goalId: "g", name: "Laptop", saved: tk(5000), expected: tk(10000), month: "2026-11" })).not.toBeNull();
    expect(goalBehind({ goalId: "g", name: "Laptop", saved: tk(9500), expected: tk(10000), month: "2026-11" })).toBeNull();
  });

  it("quiet hours across midnight", () => {
    expect(inQuietHours("23:30", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("06:59", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("10:00", "22:00", "07:00")).toBe(false);
    expect(inQuietHours("10:00", null, null)).toBe(false);
  });
});

describe("alert sections (the bell popup)", () => {
  // Newest first, as the service loads them.
  const alerts = [
    { id: "a", kind: "GOAL_BEHIND", severity: "INFO", read: false },
    { id: "b", kind: "LARGE_TX", severity: "WARNING", read: true },
    { id: "c", kind: "BUDGET_OVERRUN", severity: "WARNING", read: false },
    { id: "d", kind: "CASH_SHORTAGE", severity: "CRITICAL", read: false },
    { id: "e", kind: "BUDGET_OVERRUN", severity: "CRITICAL", read: false },
    { id: "f", kind: "SOMETHING_NEW", severity: "INFO", read: true },
  ];

  it("groups by area in a fixed order and leaves out empty sections", () => {
    const sections = groupBySegment(alerts);
    expect(sections.map((s) => s.key)).toEqual(["spending", "bills", "goals", "other"]);
    expect(sections[0]).toMatchObject({ label: "Spending & budget", tone: "amber", count: 3, unread: 2 });
    expect(sections[3]).toMatchObject({ count: 1, unread: 0 });
  });

  it("inside a section: unread first, then the most severe, then newest", () => {
    expect(groupBySegment(alerts)[0].alerts.map((a) => a.id)).toEqual(["e", "c", "b"]);
  });

  it("no alerts, no sections; unknown kinds fall under Other", () => {
    expect(groupBySegment([])).toEqual([]);
    expect(segmentOf("LOW_FUND").key).toBe("fund");
    expect(segmentOf("SOMETHING_NEW").key).toBe("other");
  });
});
