import { describe, expect, it } from "vitest";
import { formatBDT, toPaisa } from "@/server/core/money";
import {
  balanceEffect, findDuplicatePairs, firstRunOn, keyWords, mapCsv, matchConfidence, merchantKey, mergeOrder, monthSplit, namedWallet,
  nextRuleStatus, pairKey, parseCsv, planStatement, sharedWord, statementKeys, suggestCategory, type LedgerEntry, type StatementLine,
} from "./rules";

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

  it("reads a bKash statement: TrxID, date with time, direction from the transaction type", () => {
    const csv = [
      "Date,TrxID,Type,Details,Amount",
      "09/11/2026 10:00,BKK9W7Z4GC,Payment,Pathao,186",
      "03/11/2026 21:40,BKC3P9S6ZV,Add Money,From DBBL Bank,3000",
      "07/11/2026 11:20,BKH7U5X2EA,Cash Out,Agent 01922-XXXXXX,1500",
    ].join("\n");
    const out = mapCsv(csv, { date: "Date", description: "Details", amount: "Amount", type: "Type", ref: "TrxID" }, (v) => toPaisa(v));
    expect(out.rows.map((r) => [r.day, r.type, r.description, r.ref])).toEqual([
      ["2026-11-09", "EXPENSE", "Payment · Pathao", "BKK9W7Z4GC"],
      ["2026-11-03", "INCOME", "Add Money · From DBBL Bank", "BKC3P9S6ZV"],
      ["2026-11-07", "EXPENSE", "Cash Out · Agent 01922-XXXXXX", "BKH7U5X2EA"],
    ]);
  });
});

describe("CSV import: duplicate detection", () => {
  const DBBL = "w-dbbl", BKASH = "w-bkash", CASH = "w-cash";
  const wallets = [{ id: BKASH, name: "bKash" }, { id: CASH, name: "Cash" }, { id: DBBL, name: "DBBL Bank" }];
  const others = (id: string) => wallets.filter((w) => w.id !== id);
  let n = 0;
  const line = (day: string, description: string, taka: number, categoryName = "Other", ref?: string): StatementLine => {
    const type = taka < 0 ? "EXPENSE" : "INCOME";
    const amount = toPaisa(Math.abs(taka));
    return { line: ++n + 1, day, description, type, amount, categoryName, key: statementKeys([{ day, type, amount, description, ref }])[0] };
  };
  const entry = (walletId: string, day: string, description: string, taka: number, more: Partial<LedgerEntry> = {}): LedgerEntry => ({
    id: `e${++n}`, kind: "entry", walletId, day, description, type: taka < 0 ? "EXPENSE" : "INCOME", amount: toPaisa(Math.abs(taka)),
    categoryName: "Other", tied: false, locked: false, ...more,
  });
  const plan = (walletId: string, lines: StatementLine[], entries: LedgerEntry[], savedKeys = new Set<string>()) =>
    planStatement(walletId, lines, { savedKeys, entries, otherWallets: others(walletId) });

  it("ignores the words banks and bKash add around a merchant", () => {
    expect(keyWords("POS PURCHASE SHWAPNO GULSHAN-1")).toEqual(["shwapno", "gulshan"]);
    expect(merchantKey("Pay Bill · Link3 Internet")).toBe("link3");
    expect(sharedWord("Shwapno", "POS PURCHASE SHWAPNO GULSHAN")).toBe("shwapno");
    expect(sharedWord("Aarong", "POS PURCHASE YELLOW")).toBeNull();
  });

  it("keys a line by its reference, otherwise numbers identical lines so both survive", () => {
    const a = { day: "2026-11-09", type: "EXPENSE" as const, amount: 2000n, description: "Rickshaw" };
    expect(statementKeys([{ ...a, ref: "bk9a 4d6t" }])).toEqual(["ref:BK9A4D6T"]);
    expect(statementKeys([a, a])).toEqual(["2026-11-09|EXPENSE|2000|rickshaw#1", "2026-11-09|EXPENSE|2000|rickshaw#2"]);
  });

  it("skips lines imported before, and a TrxID repeated in the same file", () => {
    const first = line("2026-11-09", "Payment · Pathao", -186, "Transport", "BKK9W7Z4GC");
    const again = { ...line("2026-11-09", "Payment · Pathao", -186, "Transport", "BKK9W7Z4GC"), key: first.key };
    const out = plan(BKASH, [first, again], []);
    expect(out.get(again.line)).toMatchObject({ status: "DUPLICATE" });
    expect(plan(BKASH, [first], [], new Set([first.key])).get(first.line)).toMatchObject({ status: "DUPLICATE" });
  });

  it("matches an entry the user typed in, even when the bank posts it a day later", () => {
    const upwork = entry(DBBL, "2026-11-08", "Upwork payout", 24600);
    const l = line("2026-11-09", "BEFTN CREDIT UPWORK GLOBAL", 24600);
    expect(plan(DBBL, [l], [upwork]).get(l.line)).toMatchObject({ status: "MATCH", entry: { id: upwork.id }, reason: 'Same amount, 1 day apart, both say "upwork"', confidence: 95 });
  });

  it("matches by category when the descriptions differ (\"Groceries\" typed, \"CHALDAL\" on the statement)", () => {
    const typed = entry(DBBL, "2026-11-07", "Weekly groceries", -980, { categoryName: "Groceries" });
    const l = line("2026-11-08", "POS PURCHASE CHALDAL.COM", -980, "Groceries");
    expect(plan(DBBL, [l], [typed]).get(l.line)).toMatchObject({ status: "MATCH", reason: "Same amount, 1 day apart, both Groceries" });
  });

  it("finds an entry saved in the wrong wallet only with real evidence, not just the amount", () => {
    const inCash = entry(CASH, "2026-11-09", "Shwapno", -1420);
    const l = line("2026-11-09", "POS PURCHASE SHWAPNO GULSHAN", -1420);
    expect(plan(DBBL, [l], [inCash]).get(l.line)).toMatchObject({ status: "MATCH", entry: { walletId: CASH } });
    const unrelated = entry(CASH, "2026-11-09", "Lunch", -1420);
    expect(plan(DBBL, [l], [unrelated]).get(l.line)).toEqual({ status: "NEW" });
  });

  it("does not match different amounts, far dates, or entries already tied to a statement", () => {
    const l = line("2026-11-09", "Payment · Pathao", -186);
    expect(plan(BKASH, [l], [entry(BKASH, "2026-11-09", "Pathao", -214)]).get(l.line)).toEqual({ status: "NEW" });
    expect(plan(BKASH, [l], [entry(BKASH, "2026-11-01", "Pathao", -186)]).get(l.line)).toEqual({ status: "NEW" });
    expect(plan(BKASH, [l], [entry(BKASH, "2026-11-09", "Pathao", -186, { tied: true })]).get(l.line)).toEqual({ status: "NEW" });
  });

  it("pairs each entry with one line only: two identical fares, one typed in → one match, one new", () => {
    const typed = entry(BKASH, "2026-11-09", "Pathao", -186);
    const [a, b] = [line("2026-11-09", "Payment · Pathao", -186), line("2026-11-09", "Payment · Pathao", -186)];
    [a.key, b.key] = statementKeys([a, b]); // keyed together, as the service does with a whole file: #1 and #2
    const out = plan(BKASH, [a, b], [typed]);
    expect([out.get(a.line)?.status, out.get(b.line)?.status]).toEqual(["MATCH", "NEW"]);
  });

  it("names the other wallet in a transfer line", () => {
    expect(namedWallet("Add Money · From DBBL Bank", others(BKASH))?.id).toBe(DBBL);
    expect(namedWallet("ATM CASH WITHDRAWAL BANANI", others(DBBL))?.id).toBe(CASH);
    expect(namedWallet("Cashback · Pathao offer", others(BKASH))).toBeNull();
  });

  it("bank → bKash Add Money is a transfer, not spending + income", () => {
    const l = line("2026-11-03", "NPSB BKASH ADD MONEY 017XXXXX458", -3000);
    expect(plan(DBBL, [l], []).get(l.line)).toMatchObject({ status: "TRANSFER", otherWalletId: BKASH, mirror: null });
  });

  it("turns the other side, already imported as an expense, into half of the transfer", () => {
    const bankSide = entry(DBBL, "2026-11-03", "NPSB BKASH ADD MONEY 017XXXXX458", -3000, { tied: true });
    const l = line("2026-11-03", "Add Money · From DBBL Bank", 3000);
    expect(plan(BKASH, [l], [bankSide]).get(l.line)).toMatchObject({ status: "TRANSFER", otherWalletId: DBBL, mirror: { id: bankSide.id } });
    // …but never one that a bill, debt or goal payment uses.
    expect(plan(BKASH, [l], [{ ...bankSide, locked: true }]).get(l.line)).toMatchObject({ status: "TRANSFER", mirror: null });
  });

  it("confidence %: shared word beats category beats the amount alone; other wallets and far dates count less", () => {
    expect(matchConfidence({ gap: 0, word: true, sameCategory: true, sameWallet: true })).toBe(99);
    expect(matchConfidence({ gap: 1, word: false, sameCategory: true, sameWallet: true })).toBe(80);
    expect(matchConfidence({ gap: 0, word: false, sameCategory: false, sameWallet: true })).toBe(65);
    expect(matchConfidence({ gap: 3, word: true, sameCategory: false, sameWallet: false })).toBe(75);
  });

  it("a transfer already recorded in the app matches the line on the other statement", () => {
    const recorded = entry(BKASH, "2026-11-03", "Transfer DBBL Bank → bKash", 3000, { kind: "transfer", locked: true });
    const l = line("2026-11-03", "Add Money · From DBBL Bank", 3000);
    expect(plan(BKASH, [l], [recorded]).get(l.line)).toMatchObject({ status: "MATCH", entry: { kind: "transfer" } });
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

describe("duplicate review", () => {
  let n = 0;
  const entry = (walletId: string, day: string, description: string, taka: number, more: Partial<LedgerEntry> = {}): LedgerEntry => ({
    id: `d${++n}`, kind: "entry", walletId, day, description, type: taka < 0 ? "EXPENSE" : "INCOME", amount: toPaisa(Math.abs(taka)),
    categoryName: "Other", tied: false, locked: false, ...more,
  });

  it("finds Save pressed twice, with how sure and why", () => {
    const a = entry("cash", "2026-11-09", "Shwapno", -1420, { categoryName: "Groceries" });
    const b = entry("cash", "2026-11-09", "Shwapno Gulshan", -1420, { categoryName: "Groceries" });
    const other = entry("cash", "2026-11-09", "Aarong", -2850);
    expect(findDuplicatePairs([a, b, other], new Set())).toEqual([
      { a, b, confidence: 99, reason: 'Same amount, same day, both say "shwapno"' },
    ]);
  });

  it("skips pairs the user kept, and two entries each confirmed by a statement", () => {
    const a = entry("bkash", "2026-11-09", "Pathao", -186);
    const b = entry("bkash", "2026-11-09", "Pathao", -186);
    expect(findDuplicatePairs([a, b], new Set([pairKey(b.id, a.id)]))).toEqual([]);
    expect(findDuplicatePairs([{ ...a, tied: true }, { ...b, tied: true }], new Set())).toEqual([]);
  });

  it("puts each entry in one pair only: three equal fares make one pair", () => {
    const fares = [1, 2, 3].map(() => entry("bkash", "2026-11-09", "Pathao", -186));
    expect(findDuplicatePairs(fares, new Set())).toHaveLength(1);
  });

  it("merging keeps the bill payment, else the one on a statement; two payments can't merge", () => {
    const typed = entry("bkash", "2026-11-05", "Link3", -1200);
    const bill = entry("bkash", "2026-11-05", "Link3 Internet", -1200, { locked: true });
    const onStatement = entry("bkash", "2026-11-05", "Pay Bill · Link3", -1200, { tied: true });
    expect(mergeOrder(typed, bill)).toEqual({ keep: bill, drop: typed });
    expect(mergeOrder(typed, onStatement)).toEqual({ keep: onStatement, drop: typed });
    expect(mergeOrder(typed, { ...typed, id: "x" })?.keep).toBe(typed);
    expect(mergeOrder(bill, { ...bill, id: "y" })).toBeNull();
  });
});
