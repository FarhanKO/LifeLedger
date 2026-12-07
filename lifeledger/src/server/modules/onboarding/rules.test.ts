import { describe, expect, it } from "vitest";
import { formatBDT } from "@/server/core/money";
import { classify, compare, priorities, reEvaluate, snapshot, type Answers } from "./rules";

// Rafi's assessment (version 3): freelancer, single, supports 2 parents, rents in Dhaka.
const rafi: Answers = {
  income: { type: "FREELANCE", sources: ["Freelance"], lowestMonth: 45000, typicalMonth: 57400 },
  household: { marital: "Single", parents: 2, children: 0, siblings: 0, monthlySupport: 8000, sharesHousehold: false },
  housing: { type: "RENT", rent: 18000, city: "Dhaka" },
  obligations: { essentials: 25000, utilities: 3000, other: 0 },
  savings: { emergencyFund: 112000, wallets: 27110, dps: 100000, gold: 145000, land: 0, other: 0 },
  debts: [{ name: "Laptop loan", balance: 36000, ratePct: 14, emi: 4500 }],
  goals: [{ name: "Laptop upgrade", amount: 80000, by: "2027-12" }],
};

describe("life-stage classifier", () => {
  it("classifies Rafi as a freelancer with irregular income", () => {
    expect(classify(rafi)).toEqual({ lifeStage: "Freelancer · Irregular income", detail: "Single · supports 2 parents · rents in Dhaka" });
  });
  it("covers the other life stages", () => {
    const salaried = { ...rafi, income: { ...rafi.income, type: "SALARY" as const }, household: { ...rafi.household, parents: 0, monthlySupport: 0 } };
    expect(classify({ ...rafi, income: { ...rafi.income, type: "STUDENT" } }).lifeStage).toBe("Student");
    expect(classify({ ...salaried, household: { ...salaried.household, children: 2 } }).lifeStage).toBe("Family with dependents");
    expect(classify({ ...salaried, household: { ...salaried.household, marital: "Married" } }).lifeStage).toBe("Newly married");
    expect(classify({ ...salaried, savings: { emergencyFund: 5000, wallets: 3000, dps: 0, gold: 0, other: 0 } }).lifeStage).toBe("First-time earner");
    expect(classify(salaried).lifeStage).toBe("Young professional");
  });
});

describe("financial snapshot", () => {
  const s = snapshot(rafi);
  it("adds up committed spending: rent + support + utilities + EMI", () => {
    expect(formatBDT(s.committed)).toBe("৳33,500");
    expect(formatBDT(s.safeBaseline)).toBe("৳45,000"); // irregular income → lowest month
    expect(formatBDT(s.freeCashFlow)).toBe("৳11,500");
  });
  it("sets the 8-month emergency target of ৳2,00,000 and ৳7,350 a month", () => {
    expect(s.efMonths).toBe(8);
    expect(formatBDT(s.efTarget)).toBe("৳2,00,000");
    expect(formatBDT(s.efGap)).toBe("৳88,000");
    expect(formatBDT(s.efMonthly)).toBe("৳7,350");
  });
  it("calculates net worth from assets minus loans", () => {
    expect(formatBDT(s.netWorth)).toBe("৳3,48,110");
  });
  it("orders the top 3 priorities", () => {
    expect(priorities(rafi).map((p) => p.title)).toEqual(["Build an 8-month emergency fund", "Plan on your lowest month, not your best", "Clear the laptop loan at 14%"]);
  });
});

describe("re-evaluation between versions", () => {
  const before: Answers = { ...rafi, household: { ...rafi.household, parents: 0, monthlySupport: 0 } };
  it("explains why the emergency target moved", () => {
    expect(reEvaluate(before, rafi)).toBe("Re-evaluated just now: dependents 0 → 2, so your emergency target moved from 6 to 8 months.");
    expect(reEvaluate(null, rafi)).toBeNull();
    expect(reEvaluate(rafi, rafi)).toBeNull();
  });
  it("marks the changed rows in the comparison", () => {
    const rows = compare(before, rafi);
    expect(rows.find((r) => r.field === "Dependents")).toMatchObject({ before: "0", after: "2", changed: true });
    expect(rows.find((r) => r.field === "Life stage")?.changed).toBe(false);
  });
});
