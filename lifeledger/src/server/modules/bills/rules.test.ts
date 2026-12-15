import { describe, expect, it } from "vitest";
import { formatBDT, toPaisa } from "@/server/core/money";
import { balanceCheck, dueDatesBetween, dueLabel, eventPlan, firstDueOnOrAfter, matchesPayment, occurrenceStatus } from "./rules";

const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const TODAY = d(2026, 11, 9); // Mon 9 Nov 2026, as on the screens

describe("due dates", () => {
  it("monthly bill on the 31st falls on the last day of shorter months", () => {
    const bill = { frequency: "MONTHLY" as const, dueDay: 31, startOn: d(2026, 1, 31) };
    expect(dueDatesBetween(bill, d(2026, 2, 1), d(2026, 5, 1)).map((x) => x.getUTCDate())).toEqual([28, 31, 30]);
  });

  it("quarterly insurance repeats every 3 months from its start", () => {
    const bill = { frequency: "QUARTERLY" as const, dueDay: 14, startOn: d(2026, 11, 14) };
    const dates = dueDatesBetween(bill, d(2026, 11, 1), d(2027, 12, 1)).map((x) => x.toISOString().slice(0, 10));
    expect(dates).toEqual(["2026-11-14", "2027-02-14", "2027-05-14", "2027-08-14", "2027-11-14"]);
  });

  it("nothing before the start date", () => {
    const bill = { frequency: "MONTHLY" as const, dueDay: 5, startOn: d(2026, 11, 5) };
    expect(dueDatesBetween(bill, d(2026, 9, 1), d(2026, 11, 30))).toHaveLength(1);
  });

  it("first due date for a new bill", () => {
    expect(firstDueOnOrAfter(15, TODAY).toISOString().slice(0, 10)).toBe("2026-11-15");
    expect(firstDueOnOrAfter(5, TODAY).toISOString().slice(0, 10)).toBe("2026-12-05");
  });
});

describe("status labels (Upcoming 30 days)", () => {
  it("matches the screen", () => {
    expect(occurrenceStatus(d(2026, 11, 7), false, TODAY)).toBe("OVERDUE");
    expect(dueLabel(d(2026, 11, 7), TODAY, "OVERDUE")).toBe("Overdue · 2 days");
    expect(dueLabel(d(2026, 11, 10), TODAY, "DUE")).toBe("Due tomorrow");
    expect(dueLabel(d(2026, 11, 12), TODAY, "DUE")).toBe("In 3 days");
    expect(dueLabel(d(2026, 11, 14), TODAY, "DUE")).toBeNull();
    expect(occurrenceStatus(d(2026, 11, 1), true, TODAY)).toBe("PAID");
  });
});

describe("bill-to-balance check", () => {
  it("৳29,179 due vs ৳27,110 available → short ৳2,069, move ৳2,100", () => {
    const check = balanceCheck(toPaisa(29179), toPaisa(27110));
    expect(check.ok).toBe(false);
    expect(formatBDT(check.short)).toBe("৳2,069");
    expect(formatBDT(check.suggestedMove)).toBe("৳2,100");
    expect(balanceCheck(toPaisa(100), toPaisa(500)).ok).toBe(true);
  });
});

describe("big-event countdown", () => {
  it("cousin's wedding: 18 days, ৳2,900 a week, 38%, behind by ৳1,300", () => {
    const plan = eventPlan({ eventOn: d(2026, 11, 27), planStart: d(2026, 10, 23), target: toPaisa(12000), saved: toPaisa(4500), reminderDays: [30, 7] }, TODAY);
    expect(plan.daysLeft).toBe(18);
    expect(formatBDT(plan.perWeek)).toBe("৳2,900");
    expect(plan.percent).toBe(38);
    expect(formatBDT(plan.behindBy)).toBe("৳1,300");
    expect(plan.status).toBe("BEHIND");
    expect(plan.reminders.map((r) => [r.days, r.on.toISOString().slice(0, 10), r.sent])).toEqual([
      [30, "2026-10-28", true],
      [7, "2026-11-20", false],
    ]);
  });

  it("is urgent when behind with a week or less to go", () => {
    const plan = eventPlan({ eventOn: d(2026, 11, 14), planStart: d(2026, 10, 14), target: toPaisa(10000), saved: 0n, reminderDays: [7] }, TODAY);
    expect(plan.status).toBe("URGENT");
  });
});

describe("a bill paid straight from Transactions", () => {
  // Rent ৳18,000 due 1 Nov, category "rent".
  const rent = { categoryId: "rent", amount: toPaisa("18000") };
  const tx = (id: string, day: Date, taka = "18000", categoryId = "rent") => ({ id, categoryId, amount: toPaisa(taka), day });

  it("counts an expense in the same category, near the due date, as the payment", () => {
    expect(matchesPayment(rent, d(2026, 11, 1), tx("a", d(2026, 10, 28)), new Set())).toBe(true);
    expect(matchesPayment(rent, d(2026, 11, 1), tx("b", d(2026, 11, 10), "16200"), new Set())).toBe(true); // 90% is enough
  });

  it("ignores another category, a much smaller amount, a far-away date or a transaction already used", () => {
    expect(matchesPayment(rent, d(2026, 11, 1), tx("c", d(2026, 11, 1), "18000", "groceries"), new Set())).toBe(false);
    expect(matchesPayment(rent, d(2026, 11, 1), tx("d", d(2026, 11, 1), "9000"), new Set())).toBe(false);
    expect(matchesPayment(rent, d(2026, 11, 1), tx("e", d(2026, 11, 20)), new Set())).toBe(false);
    expect(matchesPayment(rent, d(2026, 11, 1), tx("f", d(2026, 11, 1)), new Set(["f"]))).toBe(false);
  });
});
