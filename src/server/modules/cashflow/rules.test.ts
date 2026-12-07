import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { categorySpikes, forecastClosing, incomeStability, periodTotals, weekendPattern, type FlowRow } from "./rules";

const tk = (n: number) => toPaisa(n);
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const row = (type: "INCOME" | "EXPENSE", amount: number, bucket: string | null, category: string, day = d(2026, 11, 2)): FlowRow => ({ type, amount: tk(amount), bucket, category, day });

describe("period totals (Rafi, November)", () => {
  const rows = [
    row("INCOME", 57400, null, "Freelance income"),
    row("EXPENSE", 24180, "ESSENTIALS", "Rent"),
    row("EXPENSE", 6340, "DISCRETIONARY", "Eating out"),
    row("EXPENSE", 4500, "DEBT", "Loan EMI"),
    row("EXPENSE", 5000, "SAVINGS", "Emergency fund"),
    row("EXPENSE", 2000, "GOALS", "Goal contribution"),
  ];
  it("surplus = income − essentials − discretionary − debt; savings come out of it", () => {
    const t = periodTotals(rows);
    expect(t.surplus).toBe(tk(22380));
    expect(t.leftOver).toBe(tk(15380));
  });

  it("borrowed money is not income and money lent is a receivable, not spending", () => {
    const t = periodTotals([...rows, row("INCOME", 3000, null, "Money borrowed"), row("EXPENSE", 5000, "SAVINGS", "Money lent")]);
    expect(t.income).toBe(tk(57400));
    expect(t.otherInflows).toBe(tk(3000));
    expect(t.lent).toBe(tk(5000));
    expect(t.savings).toBe(tk(5000));
  });
});

describe("patterns", () => {
  it("income stability: steady salary vs swinging freelance income", () => {
    expect(incomeStability([tk(50000), tk(50000), tk(51000)]).label).toBe("Stable");
    expect(incomeStability([tk(45000), tk(61200), tk(52800), tk(57400)]).label).toBe("Stable");
    expect(incomeStability([tk(20000), tk(80000), tk(40000)]).label).toBe("Volatile");
  });

  it("weekend (Fri/Sat) overspending is flagged at 1.5× a weekday", () => {
    const days = [d(2026, 11, 5), d(2026, 11, 6), d(2026, 11, 7), d(2026, 11, 8)]; // Thu, Fri, Sat, Sun
    const rows = [row("EXPENSE", 300, "DISCRETIONARY", "Eating out", d(2026, 11, 5)), row("EXPENSE", 1200, "DISCRETIONARY", "Eating out", d(2026, 11, 6)), row("EXPENSE", 900, "DISCRETIONARY", "Eating out", d(2026, 11, 7)), row("EXPENSE", 300, "DISCRETIONARY", "Eating out", d(2026, 11, 8))];
    const w = weekendPattern(rows, days)!;
    expect(w.ratio).toBe(3.5);
    expect(w.flagged).toBe(true);
  });

  it("a category more than 50% above its 3-month average", () => {
    const spikes = categorySpikes({ "Eating out": tk(3500), Groceries: tk(4000) }, [{ "Eating out": tk(2000), Groceries: tk(4000) }, { "Eating out": tk(2000), Groceries: tk(3800) }, { "Eating out": tk(2000), Groceries: tk(4200) }]);
    expect(spikes.map((s) => s.category)).toEqual(["Eating out"]);
    expect(spikes[0].abovePct).toBe(75);
  });

  it("end-of-month forecast", () => {
    const f = forecastClosing({ wallets: tk(27110), incomeExpected: 0n, billsDue: tk(9000), variableSpent: tk(9000), daysGone: 9, daysLeft: 21 });
    expect(f.pace).toBe(tk(1000));
    expect(f.closing).toBe(tk(27110 - 9000 - 21000));
  });
});
