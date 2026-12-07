import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { assessmentChange, earliestAffordableMonths, futureCost, monthlyNeeded, trimToFit, verdict, yearsUntil } from "./rules";

const tk = (n: number) => toPaisa(n);
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));

describe("inflation-adjusted cost", () => {
  it("future cost = today's cost × (1 + inflation)^years", () => {
    expect(yearsUntil(d(2026, 11, 9), d(2028, 11, 9))).toBe(2);
    expect(futureCost(tk(800000), 2, 900)).toBe(tk(950500)); // 8,00,000 × 1.09² = 9,50,480 → ৳100 steps
  });

  it("monthly saving needed", () => {
    expect(monthlyNeeded(tk(950500), tk(50000), 24)).toBe(tk(37530));
  });
});

describe("verdict and options", () => {
  it("Affordable / With adjustments / Not yet", () => {
    expect(verdict({ needed: tk(5000), free: tk(6000), flexible: tk(2000), ongoing: 0n, surplus: tk(10000) })).toBe("AFFORDABLE");
    expect(verdict({ needed: tk(7000), free: tk(6000), flexible: tk(2000), ongoing: 0n, surplus: tk(10000) })).toBe("WITH_ADJUSTMENTS");
    expect(verdict({ needed: tk(20000), free: tk(6000), flexible: tk(2000), ongoing: 0n, surplus: tk(10000) })).toBe("NOT_YET");
    expect(verdict({ needed: tk(1000), free: tk(6000), flexible: tk(2000), ongoing: tk(12000), surplus: tk(5000) })).toBe("NOT_YET");
  });

  it("moving the date or trimming components makes it fit", () => {
    expect(earliestAffordableMonths(tk(300000), 0n, 900, tk(10000))).toBe(40);
    expect(trimToFit(tk(300000), 0n, 2, 24, 900, tk(12000))).toBe(20);
  });

  it("each event updates the assessment", () => {
    expect(assessmentChange("CHILD", 12000)).toEqual({ childrenDelta: 1, essentialsDelta: 12000 });
    expect(assessmentChange("MARRIAGE", 5000).marital).toBe("Married");
  });
});
