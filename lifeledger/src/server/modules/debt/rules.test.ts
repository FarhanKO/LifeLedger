import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { amortize, debtToIncome, extraPaymentEffect, monthInterest, reminderText, safeToLend, shareLinks, simulate, splitPayment, trustScore } from "./rules";

const tk = (n: number) => toPaisa(n);
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const TODAY = d(2026, 11, 9);

describe("amortization", () => {
  it("a month's interest at 24% a year is 2%", () => {
    expect(monthInterest(tk(60000), 2400)).toBe(tk(1200));
  });

  it("each installment pays interest first, and the schedule ends at zero", () => {
    const s = amortize(tk(36000), 1400, tk(4500));
    expect(s.paysOff).toBe(true);
    expect(s.rows[0]).toMatchObject({ interest: tk(420), principal: tk(4080), balance: tk(31920) });
    expect(s.rows.at(-1)!.balance).toBe(0n);
    expect(s.months).toBe(9);
  });

  it("an installment that doesn't cover the interest never pays off", () => {
    expect(amortize(tk(60000), 2400, tk(1000)).paysOff).toBe(false);
  });

  it("an extra payment is all principal; an installment pays the month's interest first", () => {
    expect(splitPayment(tk(60000), 2400, tk(3000), false)).toEqual({ interest: tk(1200), principal: tk(1800) });
    expect(splitPayment(tk(60000), 2400, tk(3000), true)).toEqual({ interest: 0n, principal: tk(3000) });
  });
});

describe("FR example: ৳60,000 card at 24%, ৳3,000 a month, +৳2,000 extra", () => {
  const card = [{ id: "card", name: "Credit card", balance: tk(60000), rateBps: 2400, installment: tk(3000), customOrder: 0 }];
  const r = extraPaymentEffect(card, "AVALANCHE", tk(2000));

  it("clears it about a year sooner", () => {
    expect(r.base.months).toBe(26);
    expect(r.withExtra.months).toBe(14);
    expect(r.monthsSooner).toBe(12);
  });

  it("saves around ৳8,000 in interest", () => {
    expect(Number(r.interestSaved) / 100).toBeGreaterThan(7500);
    expect(Number(r.interestSaved) / 100).toBeLessThan(8500);
  });
});

describe("strategies", () => {
  const debts = [
    { id: "card", name: "Card", balance: tk(60000), rateBps: 2400, installment: tk(3000), customOrder: 2 },
    { id: "bnpl", name: "BNPL", balance: tk(6000), rateBps: 0, installment: tk(1000), customOrder: 1 },
    { id: "laptop", name: "Laptop", balance: tk(36000), rateBps: 1400, installment: tk(4500), customOrder: 0 },
  ];

  it("avalanche targets the highest rate, snowball the smallest balance, custom the user's order", () => {
    expect(simulate(debts, "AVALANCHE", tk(2000)).order[0].id).toBe("card");
    expect(simulate(debts, "SNOWBALL", tk(2000)).order[0].id).toBe("bnpl");
    expect(simulate(debts, "CUSTOM", tk(2000)).order[0].id).toBe("laptop");
  });

  it("avalanche never pays more interest than snowball", () => {
    const a = simulate(debts, "AVALANCHE", tk(2000));
    const s = simulate(debts, "SNOWBALL", tk(2000));
    expect(a.paysOff && s.paysOff).toBe(true);
    expect(a.totalInterest <= s.totalInterest).toBe(true);
  });

  it("peer debt stays out of DTI: only formal installments count", () => {
    expect(debtToIncome(tk(4500), tk(45000))).toBe(10);
  });
});

describe("Lending Trust Score", () => {
  it("someone who always repaid on time scores high", () => {
    const loans = [
      { amount: tk(3000), repaid: tk(3000), startedOn: d(2026, 1, 5), dueOn: d(2026, 2, 5), settledOn: d(2026, 2, 1) },
      { amount: tk(5000), repaid: tk(5000), startedOn: d(2026, 4, 1), dueOn: d(2026, 5, 1), settledOn: d(2026, 5, 1) },
    ];
    const t = trustScore(loans, TODAY);
    expect(t.score).toBeGreaterThanOrEqual(75);
    expect(t.level).toBe("Reliable");
  });

  it("late repayments and money still owed lower the score", () => {
    const loans = [
      { amount: tk(3000), repaid: tk(3000), startedOn: d(2026, 6, 1), dueOn: d(2026, 7, 1), settledOn: d(2026, 7, 25) },
      { amount: tk(8000), repaid: 0n, startedOn: d(2026, 9, 1), dueOn: d(2026, 10, 1), settledOn: null },
      { amount: tk(2000), repaid: 0n, startedOn: d(2026, 10, 15), dueOn: d(2026, 11, 1), settledOn: null },
    ];
    const t = trustScore(loans, TODAY);
    expect(t.score).toBeLessThan(50);
    expect(t.level).toBe("Risky");
  });

  it("no history = neutral 50", () => {
    expect(trustScore([], TODAY)).toMatchObject({ score: 50, level: "No history" });
  });

  it("safe-to-lend: half the surplus, never past the wallets' spare cash, scaled by trust", () => {
    const x = { avgSurplus: tk(15000), wallets: tk(40000), billsDue: tk(5000), essentials: tk(25000), score: 80 };
    expect(safeToLend(x).limit).toBe(tk(7500));
    expect(safeToLend({ ...x, score: 60 }).limit).toBe(tk(3700)); // 50% of 7,500 rounded down to ৳100
    expect(safeToLend({ ...x, wallets: tk(30000) }).limit).toBe(0n); // nothing spare after bills + essentials
  });
});

describe("reminders", () => {
  it("fills the template and builds WhatsApp / SMS links", () => {
    const text = reminderText("en", "FRIENDLY", { name: "Sumon", amount: "৳5,000", date: "10 Nov" });
    expect(text).toContain("Sumon");
    expect(text).toContain("৳5,000");
    expect(reminderText("bn", "URGENT", { name: "সুমন", amount: "৳5,000", date: "10 Nov" })).toContain("সুমন");
    const links = shareLinks("01711-000000", "hi there");
    expect(links.whatsapp).toBe("https://wa.me/8801711000000?text=hi%20there");
    expect(links.sms).toBe("sms:01711000000?body=hi%20there");
  });
});
