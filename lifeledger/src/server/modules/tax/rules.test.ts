import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { computeTax, fiscalYearOf, projection, rebate, riskProfile, salaryExemption, slabTax, suitableOptions, whatToInvest, type TaxYearRules } from "./rules";

const tk = (n: number) => toPaisa(n);

// FY 2026-27 rules as the admin seeds them (from the FR: ৳3.5 lakh tax-free, 3% / 15% / ৳10 lakh rebate).
const Y: TaxYearRules = {
  taxFree: { GENERAL: 350000, WOMAN_SENIOR: 400000, DISABLED: 475000, FREEDOM_FIGHTER: 500000 },
  slabs: [{ width: 100000, ratePct: 5 }, { width: 400000, ratePct: 10 }, { width: 500000, ratePct: 15 }, { width: 500000, ratePct: 20 }, { width: 2000000, ratePct: 25 }, { width: null, ratePct: 30 }],
  salaryExemptCap: tk(450000), rebateIncomePct: 3, rebateInvestPct: 15, rebateCap: tk(1000000),
  minimumTax: { DHAKA_CTG: 5000, OTHER_CITY: 4000, ELSEWHERE: 3000 },
  freelanceExempt: true,
};
const none = { grossSalary: 0n, festivalBonus: 0n, businessIncome: 0n, freelanceIncome: 0n, otherIncome: 0n, taxPaid: 0n, freelanceClaim: false, category: "GENERAL", location: "DHAKA_CTG" };

describe("taxable income and slabs", () => {
  it("salary exemption = lower of a third of salary or the cap", () => {
    expect(salaryExemption(tk(900000), tk(450000))).toBe(tk(300000));
    expect(salaryExemption(tk(1800000), tk(450000))).toBe(tk(450000));
  });

  it("progressive slabs after the tax-free limit", () => {
    const s = slabTax(tk(649200), tk(350000), Y.slabs);
    expect(s.rows.map((r) => r.tax)).toEqual([0n, tk(5000), tk(19920)]);
    expect(s.gross).toBe(tk(24920));
  });

  it("women and senior citizens get the higher tax-free limit", () => {
    const general = computeTax({ ...none, businessIncome: tk(450000) }, Y, 0n);
    const woman = computeTax({ ...none, businessIncome: tk(450000), category: "WOMAN_SENIOR" }, Y, 0n);
    expect(general.gross).toBe(tk(5000));
    expect(woman.gross).toBe(tk(2500));
  });
});

describe("rebate = lowest of 3% of taxable income, 15% of investment, ৳10 lakh", () => {
  it("each limit can be the binding one", () => {
    expect(rebate(tk(649200), tk(50000), Y)).toBe(tk(7500)); // 15% of investment
    expect(rebate(tk(649200), tk(500000), Y)).toBe(tk(19476)); // 3% of income
    expect(rebate(tk(50000000), tk(90000000), Y)).toBe(tk(1000000)); // the ৳10 lakh cap
  });

  it("Rafi: ৳6,49,200 freelance income, ৳20,000 already in DPS", () => {
    const t = computeTax({ ...none, freelanceIncome: tk(649200) }, Y, tk(20000)); // freelance, exemption not claimed
    expect(t.gross).toBe(tk(24920));
    expect(t.rebate).toBe(tk(3000));
    expect(t.payable).toBe(tk(21920));
    expect(t.bestRebate).toBe(tk(19476));
    expect(t.investForBest).toBe(tk(129900)); // 19,476 ÷ 15% = 1,29,840 → rounded up to ৳100
  });

  it("tax never drops below the minimum tax once income is taxable", () => {
    const t = computeTax({ ...none, businessIncome: tk(400000) }, Y, tk(100000));
    expect(t.gross).toBe(tk(2500));
    expect(t.payable).toBe(tk(5000));
    expect(t.bestRebate).toBe(0n);
  });
});

describe("freelance exemption and tax already paid", () => {
  it("freelance income is taxed unless the year allows the exemption and the user claims it", () => {
    expect(computeTax({ ...none, freelanceIncome: tk(649200), freelanceClaim: true }, Y, 0n).payable).toBe(0n);
    expect(computeTax({ ...none, freelanceIncome: tk(649200), freelanceClaim: true }, { ...Y, freelanceExempt: false }, 0n).gross).toBe(tk(24920));
    // Only the freelance part is exempt: business income next to it is still taxed.
    const mixed = computeTax({ ...none, freelanceIncome: tk(300000), businessIncome: tk(450000), freelanceClaim: true }, Y, 0n);
    expect(mixed.freelanceExempt).toBe(tk(300000));
    expect(mixed.taxable).toBe(tk(450000));
  });

  it("tax deducted at source comes off what is due; paying too much leaves a refund", () => {
    const t = computeTax({ ...none, freelanceIncome: tk(649200), taxPaid: tk(6000) }, Y, tk(20000));
    expect(t.payable).toBe(tk(21920));
    expect(t.due).toBe(tk(15920));
    expect(t.refund).toBe(0n);
    const over = computeTax({ ...none, freelanceIncome: tk(649200), taxPaid: tk(25000) }, Y, tk(20000));
    expect(over.due).toBe(0n);
    expect(over.refund).toBe(tk(3080));
  });
});

describe("what to invest, risk quiz, grow your money", () => {
  it("fills options in the risk profile's order within each option's room", () => {
    const r = whatToInvest(tk(109900), "CONSERVATIVE", [
      { key: "DPS", name: "DPS", room: tk(100000) },
      { key: "SANCHAYAPATRA", name: "Sanchayapatra", room: tk(500000) },
    ]);
    expect(r.plan).toEqual([{ key: "DPS", name: "DPS", amount: tk(100000) }, { key: "SANCHAYAPATRA", name: "Sanchayapatra", amount: tk(9900) }]);
    expect(r.uncovered).toBe(0n);
  });

  it("quiz score → profile", () => {
    expect(riskProfile([1, 1, 2, 1, 2])).toBe("CONSERVATIVE");
    expect(riskProfile([2, 2, 2, 2, 2])).toBe("BALANCED");
    expect(riskProfile([3, 3, 2, 3, 3])).toBe("GROWTH");
  });

  it("matches options to the horizon: FDR/DPS under 3 years, shares only for 5+ year Growth goals", () => {
    const opts = [
      { key: "FDR", name: "FDR", risk: "LOW", minYears: 0, maxYears: 3, growthOnly: false, returnMinBps: 800, returnMaxBps: 1000 },
      { key: "SANCHAYAPATRA", name: "Sanchayapatra", risk: "LOW", minYears: 3, maxYears: null, growthOnly: false, returnMinBps: 1100, returnMaxBps: 1200 },
      { key: "SHARES", name: "DSE shares", risk: "HIGH", minYears: 5, maxYears: null, growthOnly: true, returnMinBps: 0, returnMaxBps: 1500 },
    ];
    expect(suitableOptions(1, "GROWTH", opts).map((o) => o.key)).toEqual(["FDR"]);
    expect(suitableOptions(6, "BALANCED", opts).map((o) => o.key)).toEqual(["SANCHAYAPATRA"]);
    expect(suitableOptions(6, "GROWTH", opts).map((o) => o.key)).toEqual(["SANCHAYAPATRA", "SHARES"]);
  });

  it("idle money loses value to inflation; invested money keeps more", () => {
    const idle = projection(tk(5000), 36, 0, 9);
    const invested = projection(tk(5000), 36, 1150, 9);
    expect(idle.paidIn).toBe(tk(180000));
    expect(idle.real < idle.paidIn).toBe(true);
    expect(invested.real > idle.real).toBe(true);
  });

  it("fiscal year runs July–June", () => {
    expect(fiscalYearOf(new Date(Date.UTC(2026, 10, 9)))).toBe("2026-27");
    expect(fiscalYearOf(new Date(Date.UTC(2027, 5, 30)))).toBe("2026-27");
  });
});
