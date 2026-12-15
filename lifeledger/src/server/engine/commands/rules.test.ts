import { describe, expect, it } from "vitest";
import { amountsIn, grounded, isQuestion, isSure, leftover, looksLikeEntry, normalize, parseCommand, takeDate } from "./rules";

const today = new Date("2026-11-09T00:00:00Z"); // the demo's Monday 9 Nov 2026
const read = (text: string) => parseCommand(text, today);

describe("Quick entry: amounts, dates and words", () => {
  it("reads amounts in English, Banglish and Bangla", () => {
    expect(amountsIn(normalize("৳1,500 and 2.5k"))).toEqual([1500, 2500]);
    expect(amountsIn(normalize("৩ হাজার টাকা"))).toEqual([3000]);
    expect(amountsIn(normalize("1 lakh"))).toEqual([100000]);
    expect(amountsIn(normalize("10tk"))).toEqual([10]);
    expect(amountsIn(normalize("on 5th"))).toEqual([]); // a day, not an amount
  });

  it("reads dates and takes them out of the text", () => {
    expect(takeDate("by dec 2027", today).date).toBe("2027-12-31");
    expect(takeDate("on 14 feb 2027", today).date).toBe("2027-02-14");
    expect(takeDate("by 30 nov", today).date).toBe("2026-11-30");
    expect(takeDate("by 1 jan", today).date).toBe("2027-01-01"); // already passed this year → next year
    expect(takeDate("in 6 months", today).date).toBe("2027-05-09");
    expect(takeDate(normalize("৩ বছরে"), today).date).toBe("2029-11-09");
    expect(takeDate("yesterday", today).date).toBe("2026-11-08");
    expect(takeDate("500 monthly", today).date).toBeUndefined();
  });

  it("keeps the user's own words, without filler, and strips Bangla endings", () => {
    expect(leftover("I use 10 taka in rickshaw")).toBe("Rickshaw");
    expect(leftover("আরিফকে ২০০০ টাকা ধার দিলাম")).toBe("আরিফ");
  });

  it("leaves questions to the assistant", () => {
    expect(isQuestion(normalize("How much did I spend on rickshaw?"))).toBe(true);
    expect(isQuestion(normalize("রিকশায় কত খরচ হলো"))).toBe(true);
    expect(read("Can I afford a 5000 phone")).toEqual([]);
  });
});

describe("Quick entry: what the user asked for", () => {
  it("records an expense (the user's own example, in mixed Bangla and English)", () => {
    expect(read("I use 10 টাকা ইন রিক্সা")).toEqual([{ kind: "EXPENSE", amount: 10, what: "রিক্সা", category: "Transport" }]);
    expect(read("I used.10 Taka In rickshaw.")).toEqual([{ kind: "EXPENSE", amount: 10, what: "Rickshaw", category: "Transport" }]); // as voice typing wrote it
    expect(read("I use 10 taka in rickshaw")).toEqual([{ kind: "EXPENSE", amount: 10, what: "Rickshaw", category: "Transport" }]);
    expect(read("lunch 120 from bkash yesterday")).toEqual([{ kind: "EXPENSE", amount: 120, what: "Lunch", category: "Eating out", wallet: "BKASH", date: "2026-11-08" }]);
  });

  it("splits several entries in one message", () => {
    expect(read("rickshaw 50, lunch 120").map((d) => d.kind === "EXPENSE" && [d.amount, d.category])).toEqual([[50, "Transport"], [120, "Eating out"]]);
    expect(read("চা ২০ আর বাস ৩০")).toHaveLength(2);
  });

  it("records income", () => {
    expect(read("got 57400 salary in bank")).toEqual([{ kind: "INCOME", amount: 57400, what: "Salary", category: "Salary", wallet: "BANK" }]);
    expect(read("বেতন পেলাম ৫৭৪০০")[0]).toMatchObject({ kind: "INCOME", amount: 57400, category: "Salary" });
  });

  it("moves money between the user's wallets", () => {
    expect(read("bkash theke 500 cash e")).toEqual([{ kind: "TRANSFER", amount: 500, from: "BKASH", to: "CASH" }]);
    expect(read("move 2000 from bank to bkash")).toEqual([{ kind: "TRANSFER", amount: 2000, from: "BANK", to: "BKASH" }]);
    expect(read("cash out 1000 from nagad")).toEqual([{ kind: "TRANSFER", amount: 1000, from: "NAGAD", to: "CASH" }]);
  });

  it("lends, borrows and records repayments", () => {
    expect(read("Arif ke 2000 dhar dilam")).toEqual([{ kind: "LEND", amount: 2000, person: "Arif" }]);
    expect(read("আরিফকে ২০০০ টাকা ধার দিলাম")[0]).toMatchObject({ kind: "LEND", person: "আরিফ" });
    expect(read("borrowed 1000 from Karim till 30 nov")).toEqual([{ kind: "BORROW", amount: 1000, person: "Karim", due: "2026-11-30" }]);
    expect(read("Arif paid back 1000")).toEqual([{ kind: "REPAID_TO_ME", amount: 1000, person: "Arif" }]);
    expect(read("paid back Karim 500")).toEqual([{ kind: "I_REPAID", amount: 500, person: "Karim" }]);
  });

  it("creates goals and adds to them", () => {
    expect(read("new goal laptop 80000 by dec 2027")).toEqual([{ kind: "GOAL_NEW", name: "Laptop", amount: 80000, by: "2027-12-31", goalKind: "GADGET" }]);
    expect(read("save for hajj 300000 in 3 years")).toEqual([{ kind: "GOAL_NEW", name: "Hajj", amount: 300000, by: "2029-11-09", goalKind: "HAJJ" }]);
    expect(read("add 2000 to laptop goal from bkash")).toEqual([{ kind: "GOAL_ADD", amount: 2000, goal: "Laptop", wallet: "BKASH" }]);
    expect(read("add 5000 to emergency fund")).toEqual([{ kind: "FUND_ADD", amount: 5000 }]);
  });

  it("pays and adds bills, sets a budget and starts a countdown", () => {
    expect(read("paid the DESCO bill")).toEqual([{ kind: "BILL_PAY", bill: "DESCO" }]);
    expect(read("add internet bill 1200 every month on 5th")).toEqual([{ kind: "BILL_NEW", name: "Internet", amount: 1200, dueDay: 5, category: "Utilities" }]);
    expect(read("set groceries budget to 8000")).toEqual([{ kind: "BUDGET_SET", category: "Groceries", amount: 8000 }]);
    expect(read("countdown wedding 200000 on 14 feb 2027")).toEqual([{ kind: "EVENT_NEW", name: "Wedding", amount: 200000, on: "2027-02-14" }]);
  });

  it("knows when its reading is only a guess (then the AI may look first)", () => {
    expect(isSure(read("rickshaw 50")[0])).toBe(true);
    expect(isSure(read("spent 300 on the thing")[0])).toBe(false);
    expect(isSure(read("Arif ke 2000 dhar dilam")[0])).toBe(true);
  });

  it("can't read some messages; those may go to the AI", () => {
    expect(read("hello there")).toEqual([]);
    expect(looksLikeEntry("spent some on the thing 300")).toBe(true);
    expect(looksLikeEntry("what is a DPS?")).toBe(false);
  });

  it("drops an AI proposal whose amount the user never said", () => {
    expect(grounded({ kind: "EXPENSE", amount: 300, what: "Tea" }, "tea 300 with friends")).toBe(true);
    expect(grounded({ kind: "EXPENSE", amount: 3000, what: "Tea" }, "tea 300 with friends")).toBe(false);
  });
});
