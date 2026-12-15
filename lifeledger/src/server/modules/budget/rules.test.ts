// Worked examples from the requirement (Member 2 · Personalized Budget & Festival Planner).
import { describe, expect, it } from "vitest";
import { formatBDT, toPaisa } from "@/server/core/money";
import {
  canTopUp, catchUp, envelopes, envelopeWeeks, flowStep, recommendSize, saveNow, typicalFestivalCost, dailyAllowance, festivalForDay, festivalPlan, generatePlan, monthlyAverage, rebalance, safeBaseline,
  setAside, surplusSplit, tk, totals, tradeOff, withActuals, type LiveLine, type Template,
} from "./rules";

const FREELANCER: Template = { lifeStage: "Freelancer", groceriesPct: 12, transportPct: 4, savingsCapPct: 15, eatingOutShare: 50, shoppingShare: 30, funShare: 20 };
const item = (name: string, amount: number, categoryName: string | null = name) => ({ name, icon: "circle", categoryName, amount: tk(amount) });
const line = (id: string, groupNo: number, planned: number, spent: number, extra: Partial<LiveLine> = {}): LiveLine => ({
  id, groupNo, name: id, kind: "PLAN", categoryName: id, planned: tk(planned), spent: tk(spent), locked: false, sortOrder: 0, ...extra,
});

describe("income", () => {
  it("safe baseline is the lowest month of the last six (irregular income)", () => {
    expect(safeBaseline([tk(45000), tk(61200), tk(52800)], tk(40000))).toBe(tk(45000));
    expect(safeBaseline([], tk(40000))).toBe(tk(40000)); // no history yet → the assessment's answer
  });
  it("surplus rule: emergency fund → half to goals → the rest is personal", () => {
    expect(surplusSplit(tk(12400), tk(600))).toEqual({ ef: tk(600), goals: tk(5900), personal: tk(5900) });
    expect(surplusSplit(tk(3000), tk(5000))).toEqual({ ef: tk(3000), goals: 0n, personal: 0n });
  });
  it("seasonal costs become monthly set-asides and averages round to ৳100", () => {
    expect(setAside(tk(3200), 3)).toBe(tk(1067)); // quarterly insurance premium
    expect(setAside(tk(12000), 12)).toBe(tk(1000)); // yearly school admission
    expect(monthlyAverage([tk(1450), tk(1700), tk(1550)])).toBe(tk(1600));
  });
});

describe("generatePlan (priority order on the safe baseline)", () => {
  // Rafi's December: ৳45,000 baseline, typical month ৳57,400, needs and installments take ৳44,767.
  const plan = generatePlan({
    template: FREELANCER, safeBaseline: tk(45000), expectedIncome: tk(57400),
    fixed: [item("Rent", 18000), item("Parents' support", 8000, "Family support")],
    setAsides: [item("Health insurance", 1067, null)],
    essentials: [item("Utilities", 5600), item("Groceries", 4400), item("Transport", 1600), item("Health", 800), item("Mobile recharge", 800)],
    efNeed: tk(7350), catchUps: [], debts: [item("Laptop loan EMI", 4500, "Loan EMI")], goals: [item("Laptop upgrade", 6700, "Goal contribution")],
    savingsBills: [], funBills: [], guardrail: null,
  });
  const by = (name: string) => plan.find((l) => l.name === name)!;

  it("plans fixed costs, essentials and installments in full, savings from what is left", () => {
    expect(plan.map((l) => l.groupNo)).toEqual([1, 1, 1, 2, 2, 2, 2, 2, 4, 3, 5, 6, 6, 6]);
    expect(by("Rent").locked).toBe(true);
    expect(by("Health insurance").kind).toBe("SET_ASIDE");
  });
  it("shares the typical extra by the surplus rule and never plans more than the typical month", () => {
    expect(by("Emergency fund").planned).toBe(tk(7350)); // ৳233 from the baseline + ৳7,117 surplus
    expect(by("Laptop upgrade").planned).toBe(tk(2600)); // half of the ৳5,283 that is left, to ৳100
    expect([by("Eating out").planned, by("Shopping").planned, by("Family & fun").planned]).toEqual([tk(1300), tk(800), tk(583)]);
    expect(plan.reduce((a, l) => a + l.planned, 0n)).toBe(tk(57400));
  });
  it("the hangover guardrail locks rent, utilities and groceries after a festival", () => {
    const after = generatePlan({
      template: FREELANCER, safeBaseline: tk(45000), expectedIncome: tk(45000), fixed: [item("Rent", 18000)], setAsides: [],
      essentials: [item("Groceries", 4400), item("Transport", 1600)], efNeed: 0n, catchUps: [], debts: [], goals: [], savingsBills: [], funBills: [], guardrail: "Eid-ul-Fitr",
    });
    expect(after.find((l) => l.name === "Groceries")).toMatchObject({ locked: true, note: "Hangover guardrail after Eid-ul-Fitr" });
    expect(after.find((l) => l.name === "Transport")!.locked).toBe(false);
  });
});

describe("generatePlan when contracts are above the safe baseline", () => {
  // A ৳5,000 DPS and ৳1,100 Netflix push needs ৳2,600 past the ৳45,000 baseline: the extra covers that first.
  const plan = generatePlan({
    template: FREELANCER, safeBaseline: tk(45000), expectedIncome: tk(52000),
    fixed: [item("Rent", 18000), item("Parents' support", 8000, "Family support")], setAsides: [],
    essentials: [item("Groceries", 11000)], efNeed: tk(7350), catchUps: [], debts: [item("Laptop loan EMI", 4500, "Loan EMI")],
    goals: [item("Laptop upgrade", 2000, "Goal contribution")], savingsBills: [item("DPS", 5000, "Transfer")], funBills: [item("Netflix", 1100, "Subscriptions")],
    guardrail: null,
  });
  it("never plans more than the typical month", () => {
    expect(plan.reduce((a, l) => a + l.planned, 0n)).toBe(tk(52000));
    expect(plan.find((l) => l.name === "Emergency fund")!.planned).toBe(tk(4400)); // ৳7,000 extra − ৳2,600 shortfall
    expect(plan.find((l) => l.name === "DPS")).toMatchObject({ groupNo: 3, locked: true });
    expect(plan.find((l) => l.name === "Netflix")!.groupNo).toBe(6);
  });
});

describe("budget versus actual", () => {
  it("each category counts on the first line that tracks it; the rest is unplanned", () => {
    const lines = [line("Eating out", 6, 3000, 0), { ...line("Family dinner", 6, 1500, 0), categoryName: "Eating out", sortOrder: 1 }];
    const r = withActuals(lines, { "Eating out": tk(2290), Health: tk(1150) });
    expect(r.lines.map((l) => l.spent)).toEqual([tk(2290), 0n]);
    expect(r.unplanned).toEqual([{ category: "Health", amount: tk(1150) }]);
    expect(totals(r.lines, tk(1150)).over).toBe(tk(1150)); // unplanned spending is overspending
  });
  it("daily allowance = remaining day-to-day budget ÷ days left", () => {
    expect(dailyAllowance([line("Groceries", 2, 6000, 3280), line("Rent", 1, 18000, 18000)], 21)).toBe(tk(130)); // ৳2,720 ÷ 21 days, to the nearest taka
  });
});

describe("overspend rebalancer", () => {
  const lines = [
    line("Groceries", 2, 6000, 1000), // essentials are protected
    line("Eating out", 6, 3000, 1000, { sortOrder: 1 }),
    line("Shopping", 6, 2000, 2850, { sortOrder: 2 }), // ৳850 over
    line("Family & fun", 6, 1000, 200, { sortOrder: 3 }),
    line("Family dinner", 6, 1500, 0, { sortOrder: 4, locked: true }), // non-negotiable
    line("Laptop fund", 5, 2000, 0, { sortOrder: 5 }),
  ];
  it("trims discretionary first, then goals, at most 20% of a line, never essentials or locked lines", () => {
    const r = rebalance(lines, 21, 20);
    expect(r.cuts).toEqual([
      { id: "Family & fun", name: "Family & fun", cut: tk(200) },
      { id: "Eating out", name: "Eating out", cut: tk(600) },
      { id: "Laptop fund", name: "Laptop fund", cut: tk(50) },
    ]);
    expect(r.uncovered).toBe(0n);
    expect(r.raises).toEqual([{ id: "Shopping", name: "Shopping", to: tk(2850) }]);
    expect(r.dailyAfter).toBeLessThan(r.dailyBefore);
  });
  it("a 10% cap covers less; the rest becomes a catch-up", () => {
    const r = rebalance(lines, 21, 10);
    expect(r.covered).toBe(tk(600));
    expect(r.uncovered).toBe(tk(250));
  });
  it("catch-up: a ৳6,000 overspend becomes ৳2,000 of extra saving for three months", () => {
    expect(catchUp(tk(6000), 3)).toEqual({ months: 3, perMonth: tk(2000) });
    expect(catchUp(tk(1400), 3).perMonth).toBe(tk(500)); // rounded up to ৳100
    expect(catchUp(tk(1000), 9).months).toBe(3); // never more than three months
  });
});

describe("trade-off slider", () => {
  it("cutting eating out by ৳1,500 closes a ৳60,000 gap in about 9 months instead of 12", () => {
    expect(tradeOff(tk(60000), tk(5000), tk(1500))).toEqual({ monthsNow: 12, monthsWithCut: 9, monthsSooner: 3 });
  });
});

describe("Festival Shield", () => {
  it("splits the vault by the template", () => {
    const split = festivalPlan(tk(18000), [{ label: "Shopping", percent: 40, color: "ink" }, { label: "Travel", percent: 25, color: "blue" }, { label: "Salami/Eidi", percent: 25, color: "violet" }, { label: "Gifts", percent: 10, color: "amber" }]);
    expect(split.map((s) => s.amount)).toEqual([tk(7200), tk(4500), tk(4500), tk(1800)]);
  });
  it("the guardrail blocks a top-up that would eat into next month's locked essentials", () => {
    expect(canTopUp(tk(27110), tk(2000), tk(29300))).toEqual({ ok: false, free: 0n });
    expect(canTopUp(tk(40000), tk(2000), tk(29300)).ok).toBe(true);
  });
  it("a bonus lands in the next festival's vault", () => {
    const eid = { name: "Eid", date: new Date(Date.UTC(2027, 2, 10)) };
    const puja = { name: "Puja", date: new Date(Date.UTC(2026, 9, 20)) };
    expect(festivalForDay([eid, puja], new Date(Date.UTC(2026, 10, 9)))?.name).toBe("Eid");
    expect(festivalForDay([eid, puja], new Date(Date.UTC(2026, 9, 1)))?.name).toBe("Puja");
  });
});

describe("festival size templates", () => {
  const sizes = [
    { name: "Small", keywords: ["birthday", "puja"] },
    { name: "Moderate", keywords: ["boishakh", "christmas"] },
    { name: "Big", keywords: ["eid", "durga", "wedding"] },
  ];
  it("recommends a size from words in the festival name", () => {
    expect(recommendSize("Eid-ul-Fitr", sizes)?.name).toBe("Big");
    expect(recommendSize("Pohela Boishakh", sizes)?.name).toBe("Moderate");
    expect(recommendSize("Mim's birthday", sizes)?.name).toBe("Small");
  });
  it("picks the biggest size when several match, and the middle one when none do", () => {
    expect(recommendSize("Durga Puja", sizes)?.name).toBe("Big");
    expect(recommendSize("Songkran", sizes)?.name).toBe("Moderate");
  });
  it("typical cost is a share of one month's safe baseline, rounded to ৳500", () => {
    // Rafi: safe baseline ৳45,000 → Big (60%) ৳27,000, Moderate (30%) ৳13,500, Small (10%) ৳4,500
    expect(formatBDT(typicalFestivalCost(toPaisa("45000"), 60))).toBe("৳27,000");
    expect(formatBDT(typicalFestivalCost(toPaisa("45000"), 30))).toBe("৳13,500");
    expect(formatBDT(typicalFestivalCost(toPaisa("45000"), 10))).toBe("৳4,500");
  });
});

describe("money flow: pay yourself first, must-pays, weekly envelopes", () => {
  it("puts each plan line in one of the 3 steps", () => {
    expect(flowStep({ groupNo: 3, kind: "PLAN", locked: false })).toBe("save"); // emergency fund
    expect(flowStep({ groupNo: 5, kind: "PLAN", locked: false })).toBe("save"); // a goal
    expect(flowStep({ groupNo: 1, kind: "PLAN", locked: true })).toBe("must"); // rent
    expect(flowStep({ groupNo: 2, kind: "PLAN", locked: true })).toBe("must"); // utilities (a bill)
    expect(flowStep({ groupNo: 4, kind: "PLAN", locked: true })).toBe("must"); // loan EMI
    expect(flowStep({ groupNo: 2, kind: "PLAN", locked: false })).toBe("envelope"); // groceries
    expect(flowStep({ groupNo: 6, kind: "PLAN", locked: false })).toBe("envelope"); // eating out
  });

  it("makes 4 envelopes: 1–7, 8–14, 15–21 and 22 to the end", () => {
    expect(envelopeWeeks(30).map((w) => `${w.from}-${w.to}`)).toEqual(["1-7", "8-14", "15-21", "22-30"]);
    expect(envelopeWeeks(28).at(-1)).toMatchObject({ from: 22, to: 28 });
  });

  it("shares the money by days, and an overspent week does not borrow from the next", () => {
    // Rafi, November (30 days): ৳13,000 of groceries, transport, eating out and shopping; today is the 9th.
    const e = envelopes(tk(13000), 30, [tk(8000), tk(2120)], 9);
    expect(e.map((x) => formatBDT(x.planned))).toEqual(["৳3,030", "৳3,030", "৳3,030", "৳3,910"]);
    expect(e[0]).toMatchObject({ state: "done", over: tk(4970), left: 0n });
    expect(e[1]).toMatchObject({ state: "now", left: tk(910) });
    expect(e[2]).toMatchObject({ state: "next", planned: tk(3030), left: tk(3030) }); // untouched by week 1
  });

  it("saves first, but never the money still needed for must-pays", () => {
    expect(saveNow(tk(7000), tk(27110), tk(12400))).toBe(tk(7000));
    expect(saveNow(tk(7000), tk(15000), tk(12400))).toBe(tk(2600)); // keep rent money
    expect(saveNow(tk(7000), tk(10000), tk(12400))).toBe(0n);
  });
});
