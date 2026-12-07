import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { expectedByNow, goalOptions, goalStatus, milestones, monthsLeft, requiredMonthly, waterfall } from "./rules";

const tk = (n: number) => toPaisa(n);
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const TODAY = d(2026, 11, 9);

describe("required monthly contribution", () => {
  it("(target − saved) ÷ months left", () => {
    expect(monthsLeft(TODAY, d(2027, 12, 31))).toBe(13);
    expect(requiredMonthly(tk(80000), tk(20000), 13)).toBe(tk(4620)); // 60,000 ÷ 13 = 4,615.38 → ৳4,620
    expect(requiredMonthly(tk(80000), tk(90000), 13)).toBe(0n);
  });
});

describe("priority waterfall (Rafi)", () => {
  const steps = waterfall({
    capacity: tk(7100), essentials: tk(25000), efSaved: tk(112000), efMonthly: tk(7350), efGap: tk(88000), highInterestDebt: 0n,
    goals: [
      { id: "hajj", name: "Parents' Hajj", required: tk(9000), priority: 2, targetDate: d(2030, 12, 1) },
      { id: "laptop", name: "Laptop upgrade", required: tk(4620), priority: 1, targetDate: d(2027, 12, 31) },
    ],
  });
  it("starter fund is already done, so the full emergency fund takes the capacity first", () => {
    expect(steps[0]).toMatchObject({ key: "STARTER_EF", allocated: 0n });
    expect(steps[2]).toMatchObject({ key: "FULL_EF", allocated: tk(7100) });
  });
  it("goals follow by priority, then the rest is free", () => {
    expect(steps[3]).toMatchObject({ goalId: "laptop", allocated: 0n });
    expect(steps[4].goalId).toBe("hajj");
    expect(steps.at(-1)!.key).toBe("FREE");
  });
  it("high-interest debt comes before the full fund", () => {
    const s = waterfall({ capacity: tk(10000), essentials: tk(25000), efSaved: tk(20000), efMonthly: tk(5000), efGap: tk(100000), highInterestDebt: tk(3000), goals: [] });
    expect(s.map((x) => x.allocated)).toEqual([tk(5000), tk(3000), tk(2000), 0n]);
  });
});

describe("status, milestones, options", () => {
  it("labels On Track, At Risk and Not Feasible", () => {
    const base = { capacity: tk(7000), saved: tk(20000), target: tk(80000), expectedByNow: tk(20000) };
    expect(goalStatus({ ...base, required: tk(4620), allocated: tk(4620) })).toBe("ON_TRACK");
    expect(goalStatus({ ...base, required: tk(4620), allocated: 0n })).toBe("AT_RISK");
    expect(goalStatus({ ...base, required: tk(9000), allocated: 0n })).toBe("NOT_FEASIBLE");
    expect(goalStatus({ ...base, required: tk(4620), allocated: tk(4620), expectedByNow: tk(30000) })).toBe("AT_RISK");
  });

  it("milestones at 25/50/75/100%", () => {
    expect(milestones(tk(20000), tk(80000)).map((m) => m.reached)).toEqual([true, false, false, false]);
  });

  it("straight-line schedule and options", () => {
    expect(expectedByNow(tk(12000), d(2026, 1, 1), d(2026, 1, 31), d(2026, 1, 16))).toBe(tk(6000));
    expect(goalOptions({ remaining: tk(60000), saved: tk(20000), pace: tk(3000), monthsLeft: 13 })).toEqual({ extendMonths: 20, lowerTarget: tk(59000) });
  });
});
