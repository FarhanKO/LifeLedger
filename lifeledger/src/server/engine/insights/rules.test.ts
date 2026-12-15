import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { billJump, freshNews, newsInterests, newsIsStale, newsRefreshWait, newsTopic, rank, rankNews, safeToSpend, weight, type NewsFacts } from "./rules";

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
  const nobody: NewsFacts = { incomeType: null, loanName: null, receivesRemittance: false, taxRoomLeft: false, goalName: null, mobileWallets: [], hasBank: false, overspending: false };

  it("picks news topics from the user's own records (Rafi: freelancer with a loan, a goal, bKash and Nagad)", () => {
    const rafi = newsInterests({ ...nobody, incomeType: "FREELANCE", loanName: "Laptop loan", taxRoomLeft: true, goalName: "Laptop upgrade", mobileWallets: ["bKash", "Nagad"], hasBank: true });
    expect(rafi).toEqual({
      prices: "Affects your monthly bills",
      loans: "You are repaying Laptop loan",
      remittance: "Your income is paid in dollars",
      tax: "You still have tax rebate room",
      work: "You earn as a freelancer",
      savings: "You are saving for Laptop upgrade",
      banking: "You use bKash and Nagad",
    });
  });

  it("uses this month's cash flow for price news, and a bank when there is no mobile wallet", () => {
    const f = newsInterests({ ...nobody, incomeType: "SALARY", receivesRemittance: true, hasBank: true, overspending: true });
    expect(f.prices).toBe("You spent more than you earned this month");
    expect(f.remittance).toBe("You receive remittances");
    expect(f.work).toBe("You earn a salary");
    expect(f.banking).toBe("You keep money in a bank");
    expect(newsInterests(nobody)).toEqual({ prices: "Affects your monthly bills" }); // nothing else known yet
  });

  it("tags salary and freelancing news as work", () => {
    expect(newsTopic("Freelancers in Bangladesh earn more from outsourcing", null)).toBe("work");
    expect(newsTopic("New pay scale for government employees", null)).toBe("work");
  });

  it("shows only articles from the 3 days before the newest one", () => {
    const at = (d: string) => ({ publishedAt: new Date(`2026-12-${d}T08:00:00Z`) });
    const kept = freshNews([at("15"), at("13"), at("12"), at("11"), at("01")]);
    expect(kept.map((a) => a.publishedAt.getUTCDate())).toEqual([15, 13, 12]); // 12 Dec is exactly 3 days back
    expect(freshNews([])).toEqual([]);
  });

  it("asks for the daily update once the last fetch is 24 hours old", () => {
    const fetched = new Date("2026-12-14T23:00:00Z"); // 05:00 Dhaka
    expect(newsIsStale(null, fetched)).toBe(true); // never fetched
    expect(newsIsStale(fetched, new Date("2026-12-15T22:59:00Z"))).toBe(false);
    expect(newsIsStale(fetched, new Date("2026-12-15T23:00:00Z"))).toBe(true);
  });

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
