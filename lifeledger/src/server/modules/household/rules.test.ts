import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { byCurrency, cashOutOptions, equalPercents, incomePercents, rankChannels, receivesRemittance, remittanceYield, settleUp, splitByPercent, withdrawalFee } from "./rules";

const tk = (n: number) => toPaisa(n);

describe("splits", () => {
  it("equal split of ৳1,000 among 3 adds up exactly", () => {
    const shares = splitByPercent(tk(1000), equalPercents(3));
    expect(shares.reduce((a, b) => a + b)).toBe(tk(1000));
    expect(shares).toEqual([33340n, 33330n, 33330n]); // 33.34% + 33.33% + 33.33%
  });

  it("income-proportional: a partner earning 60% pays 60%", () => {
    const p = incomePercents([tk(60000), tk(40000)]);
    expect(p).toEqual([6000, 4000]);
    expect(splitByPercent(tk(30000), p)).toEqual([tk(18000), tk(12000)]);
  });

  it("settle-up uses the fewest payments", () => {
    const pays = settleUp([{ memberId: "A", balance: tk(20000) }, { memberId: "B", balance: tk(-12000) }, { memberId: "C", balance: tk(-8000) }]);
    expect(pays).toEqual([{ from: "B", to: "A", amount: tk(12000) }, { from: "C", to: "A", amount: tk(8000) }]);
  });
});

describe("remittance yield", () => {
  it("compares the credited rate with the market rate and adds the 2.5% incentive", () => {
    const y = remittanceYield({ foreignCents: 20500n, creditedBdt: tk(24600), fees: tk(0), marketRateX10000: 1225000, incentiveCredited: true });
    expect(y.market).toBe(tk(25112.5));
    expect(y.spread).toBe(tk(512.5));
    expect(y.incentive).toBe(tk(615));
    expect(y.net).toBe(tk(25215));
    expect(y.creditedRate).toBe(120);
    expect(y.yieldPct).toBe(100.4);
  });

  it("ranks channels by average yield", () => {
    const r = rankChannels([{ channelName: "Payoneer", yieldPct: 97.6, net: 1n }, { channelName: "Wise", yieldPct: 101.2, net: 1n }, { channelName: "Payoneer", yieldPct: 96.4, net: 1n }]);
    expect(r.map((x) => x.channelName)).toEqual(["Wise", "Payoneer"]);
    expect(r[1].avgYield).toBe(97);
  });
});

describe("remittance by currency", () => {
  it("shows the remittance part only to people who get money from abroad", () => {
    expect(receivesRemittance({ sources: ["Salary", "Remittance"], transfers: 0 })).toBe(true); // ticked in the assessment
    expect(receivesRemittance({ sources: [], transfers: 2 })).toBe(true); // already recorded transfers
    expect(receivesRemittance({ sources: ["Tuition / part-time"], transfers: 0 })).toBe(false); // e.g. a student
  });

  it("makes one box per currency, largest first, with the rate you got vs the market", () => {
    const usd = (dollars: number, net: number, channelName: string, yieldPct: number) => ({ currency: "USD", foreignCents: BigInt(dollars * 100), market: tk(dollars * 122.5), net: tk(net), lost: tk(dollars * 122.5 - net), yieldPct, channelName });
    const boxes = byCurrency([
      usd(100, 12000, "Payoneer", 98),
      { currency: "EUR", foreignCents: 5000n, market: tk(6650), net: tk(6500), lost: tk(150), yieldPct: 97.7, channelName: "Wise" },
      usd(200, 24500, "Wise", 100),
    ]);
    expect(boxes.map((b) => b.currency)).toEqual(["USD", "EUR"]); // ৳36,500 before ৳6,500
    expect(boxes[0]).toMatchObject({ count: 2, foreignCents: 30000n, net: tk(36500), yourRate: 121.67, marketRate: 122.5, avgYield: 99, bestChannel: "Wise" });
    expect(boxes[1]).toMatchObject({ count: 1, yourRate: 130, marketRate: 133, bestChannel: "Wise" });
  });

  it("gives a single box when there is only one currency", () => {
    expect(byCurrency([{ currency: "SAR", foreignCents: 100000n, market: tk(32600), net: tk(32000), lost: tk(600), yieldPct: 98.2, channelName: "Bank" }])).toHaveLength(1);
    expect(byCurrency([])).toEqual([]);
  });
});

describe("MFS cash-out optimizer", () => {
  const table = [
    { provider: "bKash", method: "AGENT", upTo: null, rateBps: 185, fixed: 0n },
    { provider: "Rocket", method: "ATM", upTo: tk(10000), rateBps: 90, fixed: 0n },
    { provider: "Rocket", method: "ATM", upTo: null, rateBps: 180, fixed: 0n },
  ];

  it("fee = rate of the tier that fits, rounded up to the taka", () => {
    expect(withdrawalFee(tk(20000), table.slice(0, 1))).toBe(tk(370));
    expect(withdrawalFee(tk(8000), table.slice(1))).toBe(tk(72));
  });

  it("splitting into withdrawals under ৳10,000 is cheapest", () => {
    const best = cashOutOptions(tk(20000), table)[0];
    expect(best).toEqual({ provider: "Rocket", method: "ATM", pieces: 2, fee: tk(180) });
  });
});
