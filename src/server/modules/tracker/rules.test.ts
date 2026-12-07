import { describe, expect, it } from "vitest";
import { formatBDT, toPaisa } from "@/server/core/money";
import { balanceEffect, dedupeKey, firstRunOn, mapCsv, merchantKey, monthSplit, nextRuleStatus, parseCsv, suggestCategory } from "./rules";

describe("money", () => {
  it("formats with lakh grouping", () => {
    expect(formatBDT(toPaisa(200000))).toBe("৳2,00,000");
    expect(formatBDT(toPaisa(27110))).toBe("৳27,110");
    expect(formatBDT(-toPaisa(186), { sign: true })).toBe("−৳186");
    expect(formatBDT(toPaisa(24600), { sign: true })).toBe("+৳24,600");
  });
  it("parses taka text without float errors", () => {
    expect(toPaisa("1,420.50")).toBe(142050n);
    expect(toPaisa(0.1)).toBe(10n);
    expect(() => toPaisa("12.345")).toThrow();
  });
});

describe("smart categorisation", () => {
  it("takes the merchant from the description", () => {
    expect(merchantKey("Pathao ride to Banani")).toBe("pathao");
    expect(merchantKey("  Foodpanda!! order")).toBe("foodpanda");
  });

  it("learns Pathao → Transport after two tags (FR example)", () => {
    expect(nextRuleStatus(1)).toBe("PENDING");
    expect(nextRuleStatus(2)).toBe("LEARNED");
    expect(nextRuleStatus(1, "KEPT")).toBe("KEPT");
    const learned = [{ keyword: "pathao", categoryName: "Transport", status: "LEARNED" as const }];
    expect(suggestCategory("Pathao", learned)).toEqual({ categoryName: "Transport", via: "learned rule" });
    // A rule tagged only once does not auto-apply yet.
    expect(suggestCategory("Pathao", [{ ...learned[0], status: "PENDING" }])).toBeNull();
  });

  it("falls back to built-in keywords", () => {
    expect(suggestCategory("Shwapno Gulshan", [])?.categoryName).toBe("Groceries");
    expect(suggestCategory("Random shop", [])).toBeNull();
  });
});

describe("wallets and buckets", () => {
  it("income adds, expense subtracts", () => {
    expect(balanceEffect("INCOME", 100n)).toBe(100n);
    expect(balanceEffect("EXPENSE", 100n)).toBe(-100n);
  });

  it("November split for Rafi: ৳57,400 in, ৳42,020 out, Essentials 58%", () => {
    const rows = [
      { type: "INCOME" as const, bucket: null, amount: toPaisa(57400) },
      { type: "EXPENSE" as const, bucket: "ESSENTIALS" as const, amount: toPaisa(24180) },
      { type: "EXPENSE" as const, bucket: "DISCRETIONARY" as const, amount: toPaisa(6340) },
      { type: "EXPENSE" as const, bucket: "DEBT" as const, amount: toPaisa(4500) },
      { type: "EXPENSE" as const, bucket: "SAVINGS" as const, amount: toPaisa(5000) },
      { type: "EXPENSE" as const, bucket: "GOALS" as const, amount: toPaisa(2000) },
    ];
    const split = monthSplit(rows);
    expect(split.spent).toBe(toPaisa(42020));
    expect(split.surplus).toBe(toPaisa(15380));
    expect(split.buckets.map((b) => b.percent)).toEqual([58, 15, 11, 12, 5]);
  });
});

describe("CSV import", () => {
  it("parses quoted cells", () => {
    expect(parseCsv('a,"b, c",d\n1,"say ""hi""",3')).toEqual([["a", "b, c", "d"], ["1", 'say "hi"', "3"]]);
  });

  it("maps columns, reads negative amounts as expenses and day-first dates", () => {
    const csv = "Txn Date,Details,Amount\n09/11/2026,Shwapno,-1420\n08/11/2026,Upwork payout,24600\nbad,Row,1";
    const out = mapCsv(csv, { date: "Txn Date", description: "Details", amount: "Amount" }, (v) => toPaisa(v));
    expect(out.rows).toHaveLength(2);
    expect(out.rows[0]).toMatchObject({ day: "2026-11-09", type: "EXPENSE", amount: 142000n });
    expect(out.rows[1]).toMatchObject({ day: "2026-11-08", type: "INCOME" });
    expect(out.errors).toEqual([{ line: 4, message: "Bad date" }]);
  });

  it("flags duplicates by day + amount + merchant", () => {
    expect(dedupeKey("2026-11-09", 18600n, "Pathao")).toBe(dedupeKey("2026-11-09", 18600n, "PATHAO ride"));
    expect(dedupeKey("2026-11-09", 18600n, "Pathao")).not.toBe(dedupeKey("2026-11-10", 18600n, "Pathao"));
  });
});

describe("recurring entries", () => {
  const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
  it("starts this month if the day is still ahead, otherwise next month", () => {
    expect(firstRunOn(d(2026, 11, 9), 15)).toEqual(d(2026, 11, 15));
    expect(firstRunOn(d(2026, 11, 9), 7)).toEqual(d(2026, 12, 7));
    expect(firstRunOn(d(2026, 11, 9), 9)).toEqual(d(2026, 12, 9));
  });
  it("clamps day 31 to the end of shorter months", () => {
    expect(firstRunOn(d(2026, 11, 9), 31)).toEqual(d(2026, 11, 30));
    expect(firstRunOn(d(2027, 1, 31), 31)).toEqual(d(2027, 2, 28));
  });
});
