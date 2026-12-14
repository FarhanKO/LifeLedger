import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { billJump, newsRefreshWait, newsTopic, rank, rankNews, safeToSpend, weight } from "./rules";

const tk = (n: number) => toPaisa(n);

describe("Insights Engine", () => {
  it("Safe to Spend subtracts what is already promised, never below zero", () => {
    const s = safeToSpend({ incomeReceived: tk(57400), spent: tk(42020), billsBeforePayday: tk(9000), savingsLeft: 0n, essentialsLeft: tk(2000), daysToPayday: 22 });
    expect(s.amount).toBe(tk(4380));
    expect(s.perDay).toBe(tk(199.09));
    expect(safeToSpend({ incomeReceived: tk(1000), spent: tk(2000), billsBeforePayday: 0n, savingsLeft: 0n, essentialsLeft: 0n, daysToPayday: 5 })).toMatchObject({ amount: 0n, short: tk(1000) });
  });

  it("feedback weights move with accepts and dismisses", () => {
    expect(weight([])).toBe(1);
    expect(weight(["ACCEPTED", "ACCEPTED"])).toBe(1.4);
    expect(weight(["DISMISSED", "DISMISSED", "DISMISSED"])).toBe(0.3);
  });

  it("ranks by impact × urgency × weight and keeps three", () => {
    const c = (key: string, kind: string, impact: number, urgency: number) => ({ key, kind, title: key, detail: "", impact: tk(impact), urgency, link: "/", linkLabel: "" });
    const top = rank([c("a", "TRIM", 1000, 3), c("b", "FDR", 5000, 1), c("c", "PAY_EXTRA", 2000, 2), c("d", "TRIM", 100, 1)], { FDR: 0.3 });
    expect(top.map((t) => t.key)).toEqual(["c", "a", "b"]);
  });

  it("a bill more than 25% above its 3-month average", () => {
    expect(billJump("DESCO", tk(3500), [tk(2600), tk(2900), tk(2450)])!.pct).toBe(32);
    expect(billJump("DESCO", tk(2900), [tk(2600), tk(2900), tk(2450)])).toBeNull();
  });
});

describe("News & reads", () => {
  it("tags an article with the first matching money topic", () => {
    expect(newsTopic("Bangladesh Bank keeps policy rate unchanged", null)).toBe("loans");
    expect(newsTopic("Remittance inflow rises", "as the dollar settles")).toBe("remittance");
    expect(newsTopic("LPG prices set to rise", null)).toBe("prices");
    expect(newsTopic("Garment exports grow in October", null)).toBe("general");
    expect(newsTopic("New EMI rules for car buyers", null)).toBe("loans"); // "emi" as a word, not inside "remittance"
  });

  it("puts the user's own topics first, then other money news, newest first", () => {
    const a = (id: string, topic: string, day: number) => ({ id, topic, publishedAt: new Date(Date.UTC(2026, 10, day)) });
    const list = [a("old-loan", "loans", 1), a("general", "general", 9), a("prices", "prices", 8), a("new-loan", "loans", 5)];
    const ranked = rankNews(list, { loans: "You have a loan" }, 3);
    expect(ranked.map((r) => r.id)).toEqual(["new-loan", "old-loan", "prices"]);
    expect(ranked[0].why).toBe("You have a loan");
    expect(ranked[2].why).toBeNull();
  });

  it("lets the news be refreshed again only 30 minutes after the last fetch", () => {
    const fetched = new Date("2026-12-15T10:00:00Z");
    expect(newsRefreshWait(null, fetched)).toBe(0); // never fetched → go ahead
    expect(newsRefreshWait(fetched, new Date("2026-12-15T10:05:00Z"))).toBe(25);
    expect(newsRefreshWait(fetched, new Date("2026-12-15T10:29:30Z"))).toBe(1); // part of a minute counts as one
    expect(newsRefreshWait(fetched, new Date("2026-12-15T10:30:00Z"))).toBe(0);
  });
});
