import { describe, expect, it } from "vitest";
import { formatBDT, toPaisa } from "@/server/core/money";
import { balancePath, band, bestAction, explain, monthlyToClose, monthsToTarget, outOfCashLabel, resilience, runwayMonths, targetMonths, type ScoreInput } from "./rules";

const tk = (n: number) => toPaisa(n);
// Rafi on Mon 9 Nov 2026: liquid ৳1,39,110, committed ৳33,500, safe baseline ৳45,000, saving ৳7,000, EMI ৳4,500.
const rafi: ScoreInput = { liquid: tk(139110), committed: tk(33500), targetMonths: 8, monthlySaving: tk(7000), baselineIncome: tk(45000), monthlyDebt: tk(4500), incomeKind: "FREELANCE" };

describe("emergency-fund target (FR example)", () => {
  it("freelancer with 2 dependents: 3 + 2 + 3 = 8 months", () => {
    const m = targetMonths(2, true);
    expect([m.base, m.forDependents, m.forIrregular, m.total]).toEqual([3, 2, 3, 8]);
    expect(formatBDT(tk(25000) * BigInt(m.total))).toBe("৳2,00,000");
  });
  it("caps the dependents part at 3 months", () => {
    expect(targetMonths(5, false).total).toBe(6);
    expect(targetMonths(0, false).total).toBe(3);
  });
  it("closes the ৳88,000 gap in 12 months with ৳7,350 a month (rounded up to ৳50)", () => {
    expect(monthlyToClose(tk(88000), 12)).toBe(tk(7350));
    expect(monthsToTarget(tk(88000), tk(7350))).toBe(12);
    expect(monthsToTarget(tk(88000), tk(7000))).toBe(13);
    expect(monthsToTarget(0n, tk(7000))).toBe(0);
    expect(monthsToTarget(tk(1000), 0n)).toBeNull();
  });
});

describe("cash runway", () => {
  it("lasts 4.2 months for Rafi and runs out in mid-March", () => {
    expect(runwayMonths(tk(139110), tk(33500))).toBe(4.2);
    expect(outOfCashLabel(new Date(Date.UTC(2026, 10, 9)), 4.2)).toBe("mid-March");
  });
  it("has no end when there is no shortfall", () => {
    expect(runwayMonths(tk(1000), 0n)).toBeNull();
  });
  it("draws the balance down month by month and stops below zero", () => {
    expect(balancePath(tk(10), tk(4), 4)).toEqual([tk(10), tk(6), tk(2), null]);
  });
});

describe("Resilience Score", () => {
  it("scores Rafi 65 · Stable from the four weighted parts", () => {
    const r = resilience(rafi);
    expect(r.score).toBe(65);
    expect(r.band.name).toBe("Stable");
    expect(r.components.map((c) => c.weight)).toEqual([35, 25, 25, 15]);
  });
  it("uses the band edges from the requirement", () => {
    expect([band(39).name, band(40).name, band(60).name, band(80).name]).toEqual(["Fragile", "Vulnerable", "Stable", "Resilient"]);
  });
  it("picks the action that raises the score the most", () => {
    const best = bestAction(rafi);
    expect(best.gain).toBeGreaterThan(0);
    expect(best.score).toBe(Math.max(...best.options.map((o) => o.score)));
  });
  it("explains the numbers in plain words", () => {
    const text = explain({ months: targetMonths(2, true), essentials: tk(25000), target: tk(200000), saved: tk(112000), gap: tk(88000), monthlyNeeded: tk(7350), runwayStops: 4.2, score: 65, band: "Stable" });
    expect(text).toContain("8 months");
    expect(text).toContain("৳7,350");
    expect(text).toContain("Irregular income adds 3");
  });
});
