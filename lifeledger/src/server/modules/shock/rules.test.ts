// Worked examples from the requirement and the screen (Member 3 · Shock Simulator & Recovery Planner).
import { describe, expect, it } from "vitest";
import { goalImpact, recoveryChanges, recoveryPlan, recoveryProgress, sensitivity, simulate, tierOf, weeklyChecklist, type Payment, type SimInput } from "./rules";

const tk = (n: number) => BigInt(Math.round(n * 100));

// Rafi: ৳1,39,110 liquid, ৳45,000 safe baseline, ৳33,500 essentials, bills and EMIs a month.
const rafi: SimInput = {
  liquid: tk(139110), baseline: tk(45000), safeZone: tk(25000),
  needs: [{ label: "Rent & family", amount: tk(26000) }, { label: "Bills", amount: tk(3000) }, { label: "Loan EMIs", amount: tk(4500) }],
  // Job loss in month 1 for 4 months (৳30,000 severance), then a ৳80,000 hospital bill in month 3, 40% insured.
  shocks: [{ type: "JOB_LOSS", startMonth: 1, months: 4, severance: 30000 }, { type: "MEDICAL", month: 3, bill: 80000, insurancePct: 40 }],
};

describe("simulate (12 months, combined shocks)", () => {
  const r = simulate(rafi);
  it("finds the cash-out month, lowest balance, shortfall and year-end balance", () => {
    expect(r.cashOut?.month).toBe(4);
    expect(r.lowest).toMatchObject({ month: 4, balance: tk(-12890) });
    expect(r.shortfall).toBe(tk(14280)); // −12,890 in month 4 + −1,390 in month 5
    expect(r.shortfallMonths).toEqual([4, 5]);
    expect(r.end).toBe(tk(79110));
  });
  it("runway shrinks from 4.2 months to 3.6", () => {
    expect(r.runwayBefore).toBe(4.2);
    expect(r.runwayAfter).toBe(3.6); // 3 full months + ৳20,610 of the ৳33,500 month-4 drop
  });
  it("the waterfall adds up from the start balance to the end balance", () => {
    const labels = r.waterfall.map((w) => w.label);
    expect(labels).toEqual(["Start", "Income", "Job loss", "Rent & family", "Bills", "Loan EMIs", "Medical", "End"]);
    const moves = r.waterfall.filter((w) => w.kind !== "total").reduce((a, w) => a + w.value, 0n);
    expect(tk(139110) + moves).toBe(r.end);
    expect(r.waterfall.find((w) => w.label === "Job loss")!.value).toBe(tk(-150000)); // 4 × ৳45,000 − ৳30,000 severance
    expect(r.waterfall.find((w) => w.label === "Medical")!.value).toBe(tk(-48000)); // 60% of ৳80,000
  });
  it("goal contributions pause while the balance is under the safe zone", () => {
    expect(r.pausedMonths).toBe(5); // months 3–7
    expect(r.categoryImpact[0]).toMatchObject({ label: "Rent & family", percent: 52 });
  });
  it("no shocks → never runs out", () => {
    const calm = simulate({ ...rafi, shocks: [] });
    expect(calm.cashOut).toBeNull();
    expect(calm.end).toBe(tk(139110 + 12 * 11500));
  });
});

describe("sensitivity", () => {
  it("shows what each factor is worth", () => {
    expect(sensitivity(rafi)).toEqual([
      { label: "Each extra month of job loss", value: "Lowest balance falls by ৳33,500" }, // month 5: −৳46,390 instead of −৳12,890,
      { label: "Insurance 40% → 80%", value: "Lowest balance improves by ৳32,000" },
    ]);
  });
});

describe("goals and the emergency fund", () => {
  it("each goal waits for the paused months; the fund for the months to refill it", () => {
    expect(goalImpact(["Laptop upgrade"], 5, { saved: tk(112000), used: tk(152000), monthly: tk(7350) })).toEqual([
      { name: "Laptop upgrade", months: 5 },
      { name: "Emergency fund", months: 16 }, // ৳1,12,000 ÷ ৳7,350, rounded up
    ]);
    expect(goalImpact(["Laptop upgrade"], 0, { saved: tk(112000), used: 0n, monthly: tk(7350) })).toEqual([]);
  });
});

describe("recovery planner", () => {
  const p = (name: string, categoryName: string | null, amount: number, extra: Partial<Payment> = {}): Payment => ({ id: name, source: "LINE", name, categoryName, amount: tk(amount), locked: false, ...extra });
  const payments = [
    p("Rent", "Rent", 18000, { locked: true }), p("Groceries", "Groceries", 6000), p("Transport", "Transport", 2000),
    p("Laptop EMI", "Loan EMI", 4500, { locked: true }), p("Laptop fund", "Goal contribution", 2000),
    p("Eating out", "Eating out", 3000), p("Family dinner", "Entertainment", 1500, { locked: true }),
    p("DPS", "Transfer", 5000, { source: "BILL" }), p("Netflix", "Subscriptions", 1100, { source: "BILL" }),
  ];
  const plan = recoveryPlan(payments);
  it("ranks payments into the three tiers", () => {
    expect(tierOf({ categoryName: "Groceries" })).toBe(1);
    expect(tierOf({ categoryName: "Loan EMI" })).toBe(2);
    expect(tierOf({ categoryName: "Eating out" })).toBe(3);
    expect(tierOf({ categoryName: null, kind: "SET_ASIDE" })).toBe(2);
    expect(plan.tiers.map((t) => t.items.length)).toEqual([2, 2, 5]);
  });
  it("cuts Tier 3 first: pauses goals, DPS and subscriptions, keeps 15% of eating out, respects locked lines", () => {
    const by = (n: string) => plan.items.find((x) => x.name === n)!;
    expect(by("Laptop fund")).toMatchObject({ action: "PAUSE", keep: 0n });
    expect(by("Eating out")).toMatchObject({ action: "REDUCE", keep: tk(500) }); // 15% of ৳3,000 → ৳500
    expect(by("Family dinner").action).toBe("KEEP");
    expect(by("Laptop EMI").action).toBe("RESCHEDULE");
    expect(plan.freed).toBe(tk(2000 + 2500 + 5000 + 1100));
  });
  it("builds a four-week checklist from the cuts and the shocks", () => {
    const tasks = weeklyChecklist(plan, rafi.shocks, "৳1,39,110");
    expect(tasks[0]).toEqual({ week: 1, title: "Pause Laptop fund (৳2,000 a month)" });
    expect(tasks.some((t) => t.title === "Cancel Netflix (৳1,100 a month)")).toBe(true);
    expect(tasks.some((t) => t.title.startsWith("Ask your lender to reschedule the Laptop EMI"))).toBe(true);
    expect(tasks.some((t) => t.title === "Send the hospital bills to your insurer for the claim")).toBe(true);
    expect(new Set(tasks.map((t) => t.week))).toEqual(new Set([1, 2, 3, 4]));
  });
  it("tracks progress until savings are back at the pre-shock level", () => {
    expect(recoveryProgress(tk(139110), tk(139110), tk(139110))).toMatchObject({ dipped: false, recovered: false });
    expect(recoveryProgress(tk(139110), tk(39110), tk(89110))).toMatchObject({ recovered: false, percent: 50, toGo: tk(50000) });
    expect(recoveryProgress(tk(139110), tk(39110), tk(140000))).toMatchObject({ recovered: true, percent: 100 });
  });
});

describe("recoveryChanges (what an activated plan changed, so it can be shown and undone)", () => {
  it("lists the normal amount and the amount while Recovery Mode is on", () => {
    const rows = recoveryChanges([
      { source: "LINE", id: "l1", name: "Eating out", planned: 3500, keep: 500 },
      { source: "LINE", id: "l2", name: "Emergency fund", planned: 5000, keep: 0 },
      { source: "BILL", id: "b1", name: "Netflix", planned: 1100 },
      { source: "LINE", id: "l3", name: "Shopping", planned: 2000 }, // an older plan without "keep"
    ]);
    expect(rows).toEqual([
      { name: "Eating out", where: "Budget", before: 3500, during: 500, paused: false },
      { name: "Emergency fund", where: "Budget", before: 5000, during: 0, paused: true },
      { name: "Netflix", where: "Bill", before: 1100, during: 0, paused: true },
      { name: "Shopping", where: "Budget", before: 2000, during: null, paused: false },
    ]);
  });
});
