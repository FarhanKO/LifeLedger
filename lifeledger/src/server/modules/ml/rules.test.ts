import { describe, expect, it } from "vitest";
import { generateHouseholds, HIES_2022, shareProfile, spentOf } from "./dataset";
import {
  addMonthKey, auc, fitLogistic, fitRidge, forecastFeatures, mape, median, nearestPeers, percentileOf, predictLogistic, predictRidge, riskFeatures, solve,
} from "./rules";

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("training dataset", () => {
  const households = generateHouseholds();

  it("has 1,200 households × 24 months and is the same on every run", () => {
    expect(households).toHaveLength(1200);
    expect(households.flatMap((h) => h.months)).toHaveLength(28800);
    expect(generateHouseholds(3)).toEqual(generateHouseholds(3));
  });

  it("its first month matches the BBS HIES 2022 averages", () => {
    const first = households.map((h) => ({ ...h.months[0], area: h.area }));
    const within = (value: number, target: number, tolerance: number) => expect(Math.abs(value / target - 1)).toBeLessThan(tolerance);
    within(mean(first.map((m) => m.income)), HIES_2022.income, 0.05);
    within(mean(first.filter((m) => m.area !== "Rural").map((m) => m.income)), HIES_2022.urbanIncome, 0.05);
    within(mean(first.filter((m) => m.area === "Rural").map((m) => m.income)), HIES_2022.ruralIncome, 0.05);
    within(mean(first.map((m) => m.essentials + m.discretionary)), HIES_2022.consumption, 0.08);
    const foodShare = first.reduce((a, m) => a + m.food, 0) / first.reduce((a, m) => a + m.essentials + m.discretionary, 0);
    expect(Math.abs(foodShare - HIES_2022.foodShare)).toBeLessThan(0.03);
  });

  it("Eid months cost more than ordinary months", () => {
    const muslim = households.filter((h) => !h.hindu);
    const spentIn = (m: string) => mean(muslim.map((h) => spentOf(h.months.find((x) => x.month === m)!)));
    expect(spentIn("2026-05")).toBeGreaterThan(spentIn("2026-04") * 1.2); // Eid-ul-Adha
  });

  it("share profile: needs + wants + loans + kept = 100% of income", () => {
    const s = shareProfile([{ month: "2026-10", income: 50000, food: 9000, essentials: 25000, discretionary: 10000, debt: 5000 }]);
    expect(s).toEqual({ avgIncome: 50000, essentialsPct: 50, discretionaryPct: 20, debtPct: 10, savedPct: 20 });
  });
});

describe("spending forecast (ridge regression)", () => {
  it("solves a small system of equations", () => {
    // 2a + b = 5, a + 3b = 10 → a = 1, b = 3
    const [a, b] = solve([[2, 1], [1, 3]], [5, 10]);
    expect(a).toBeCloseTo(1);
    expect(b).toBeCloseTo(3);
  });

  it("recovers the line the data came from", () => {
    // y = 0.1 + 0.5·x1 − 0.2·x2 exactly
    const X = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [3, 2]];
    const y = X.map(([a, b]) => 0.1 + 0.5 * a - 0.2 * b);
    const m = fitRidge(X, y, ["x1", "x2"], 1e-9);
    expect(m.coef[0]).toBeCloseTo(0.5);
    expect(m.coef[1]).toBeCloseTo(-0.2);
    expect(m.intercept).toBeCloseTo(0.1);
    // The parts add up to the prediction.
    const p = predictRidge(m, [2, 3]);
    expect(p.value).toBeCloseTo(0.1 + 1 - 0.6);
    expect(m.intercept + p.parts[0] + p.parts[1]).toBeCloseTo(p.value);
  });

  it("builds ratio inputs from the months before the target (worked example)", () => {
    const rows = [
      { month: "2026-05", income: 40000, spent: 30000 }, { month: "2026-06", income: 40000, spent: 30000 }, { month: "2026-07", income: 40000, spent: 30000 },
      { month: "2026-08", income: 40000, spent: 33000 }, { month: "2026-09", income: 40000, spent: 36000 }, { month: "2026-10", income: 50000, spent: 39000 },
    ];
    const f = forecastFeatures(rows, "2027-03")!;
    expect(f.avg3).toBe(36000);
    expect(f.x[0]).toBeCloseTo(39000 / 36000 - 1); // momentum
    expect(f.x[1]).toBeCloseTo((36000 - 30000) / 36000); // trend
    expect(f.x[2]).toBeCloseTo(50000 / ((40000 + 40000 + 50000) / 3) - 1); // income change
    expect(f.x.slice(3)).toEqual([1, 0, 0]); // March 2027 = Eid-ul-Fitr; no Eid in Aug–Oct
    expect(forecastFeatures(rows.slice(0, 2), "2026-08")).toBeNull();
  });

  it("measures error as a percentage of what really happened", () => {
    expect(mape([110, 90], [100, 100])).toBe(10);
  });

  it("adds months across a year end", () => {
    expect(addMonthKey("2026-11", 2)).toBe("2027-01");
  });
});

describe("overspend risk (logistic regression)", () => {
  it("learns that a low savings rate means more overspending", () => {
    const X: number[][] = [];
    const y: number[] = [];
    for (let i = 0; i < 200; i++) {
      const rate = (i % 40) / 100 - 0.1; // −10% … +29%
      X.push([rate]);
      y.push(rate < 0.05 ? 1 : 0);
    }
    const m = fitLogistic(X, y, ["savingsRate"], 600, 1);
    expect(m.coef[0]).toBeLessThan(0);
    expect(predictLogistic(m, [-0.05]).p).toBeGreaterThan(0.8);
    expect(predictLogistic(m, [0.25]).p).toBeLessThan(0.2);
  });

  it("AUC is 1 for a perfect ranking and 0.5 for none", () => {
    expect(auc([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1])).toBe(1);
    expect(auc([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1])).toBe(0.5);
  });

  it("risk inputs: savings rate, income wobble, loan share, Eid, momentum, dependants", () => {
    const rows = [
      { month: "2026-08", income: 50000, spent: 40000 }, { month: "2026-09", income: 50000, spent: 40000 }, { month: "2026-10", income: 50000, spent: 40000 },
    ];
    const x = riskFeatures(rows, "2026-11", 2, 4500)!;
    [0.2, 0, 0.09, 0, 0, 2].forEach((v, i) => expect(x[i]).toBeCloseTo(v));
  });
});

describe("households like you (k-nearest neighbours)", () => {
  const base = { essentialsPct: 50, discretionaryPct: 20, debtPct: 0, savedPct: 30 };
  const rows = [
    { id: 1, avgIncome: 55000, members: 3, dependants: 2, area: "Dhaka", incomeType: "FREELANCE", ...base },
    { id: 2, avgIncome: 60000, members: 3, dependants: 2, area: "Dhaka", incomeType: "FREELANCE", ...base },
    { id: 3, avgIncome: 15000, members: 6, dependants: 5, area: "Rural", incomeType: "BUSINESS", ...base },
    { id: 4, avgIncome: 200000, members: 4, dependants: 2, area: "Dhaka", incomeType: "SALARY", ...base },
  ];

  it("finds the most similar households first", () => {
    const peers = nearestPeers({ avgIncome: 57000, members: 3, dependants: 2, area: "Dhaka", incomeType: "FREELANCE" }, rows, 2);
    expect(peers.map((p) => p.id).sort()).toEqual([1, 2]);
  });

  it("with incomeWeight 0, matches people in the same position whatever they earn", () => {
    // A Dhaka freelancer earning ৳3,00,000 still gets the two Dhaka freelancers, not the high-paid salaried household.
    const peers = nearestPeers({ avgIncome: 300000, members: 3, dependants: 2, area: "Dhaka", incomeType: "FREELANCE" }, rows, 2, 0);
    expect(peers.map((p) => p.id).sort()).toEqual([1, 2]);
  });

  it("median and percentile", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(percentileOf(30, [10, 20, 30, 40])).toBe(50);
  });
});
