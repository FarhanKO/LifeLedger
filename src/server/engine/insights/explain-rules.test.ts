import { describe, expect, it } from "vitest";
import { toPaisa } from "@/server/core/money";
import { composeOffline, seriesFacts, seriesStats, unknownFigures, type Facts, type Series } from "./explain-rules";

const tk = (n: number) => toPaisa(n);
const LABELS = ["May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
/** values = full months then this month so far; toDate = what each month had by the same day (defaults to 0). */
const series = (label: string, values: number[], toDate: number[] = [], project = true): Series => ({
  label, project, months: values.map((v, i) => ({ label: LABELS[i], value: tk(v), toDate: tk(toDate[i] ?? 0) })),
});

describe("Explain this — history analysis", () => {
  // Food: May–Oct rise by ৳1,000 a month; on 9 Nov (day 9 of 30) ৳4,500 is spent so far.
  const food = series("Food", [8000, 9000, 10000, 11000, 12000, 13000, 4500]);

  it("finds the average, lowest and highest month, and the trend line", () => {
    const st = seriesStats(food, 9, 30)!;
    expect(st.months).toBe(6);
    expect(st.avg).toBe(tk(10500));
    expect(st.min).toEqual({ label: "May", value: tk(8000) });
    expect(st.max).toEqual({ label: "Oct", value: tk(13000) });
    expect(st.slope).toBe(tk(1000));
    expect(st.trend).toBe("rising");
    expect(st.nextMonth).toBe(tk(14000)); // 10,500 + 1,000 × 3.5
  });

  it("without same-day history, projects this month at a straight daily pace", () => {
    const st = seriesStats(food, 9, 30)!;
    expect(st.currentFull).toBe(tk(15000)); // 4,500 × 30 ÷ 9
    expect(st.vsAvgPct).toBe(43); // (15,000 − 10,500) ÷ 10,500
  });

  it("with same-day history, uses the user's own rhythm (rent paid early is not multiplied up)", () => {
    // Earlier months had ৳6,000 of their ৳10,000 by day 9 (rent first); this month has ৳6,600 by day 9.
    const st = seriesStats(series("Spending", [10000, 10000, 10000, 6600], [6000, 6000, 6000]), 9, 30)!;
    expect(st.sameDayAvg).toBe(tk(6000));
    expect(st.currentFull).toBe(tk(11000)); // 6,600 × 30,000 ÷ 18,000
    expect(st.vsAvgPct).toBe(10);
  });

  it("skips months before the history starts, and calls small wobbles steady", () => {
    const st = seriesStats(series("Income", [0, 0, 10000, 10100, 9900, 10000, 5000], [], false), 9, 30)!;
    expect(st.months).toBe(4);
    expect(st.min.label).toBe("Sep");
    expect(st.trend).toBe("steady");
    expect(st.currentFull).toBe(tk(5000)); // income is never projected
    expect(st.vsAvgPct).toBe(-50);
  });

  it("needs at least two complete months with data", () => {
    expect(seriesStats(series("Food", [0, 8000, 3000]), 9, 30)).toBeNull();
  });

  it("writes the history as sentences with every figure formatted", () => {
    const f = seriesFacts(food, seriesStats(food, 9, 30)!, 9);
    expect(f.sentences[0]).toBe("Over the last 6 months your food averaged ৳10,500 a month (lowest ৳8,000 in May, highest ৳13,000 in Oct).");
    expect(f.sentences[1]).toBe("It has been rising by about ৳1,000 a month.");
    expect(f.sentences[3]).toBe("At your usual rhythm this month would end near ৳15,000 — 43% above your average.");
    expect(f.months.at(-1)).toEqual({ month: "Nov", amount: "৳4,500", current: true });
  });

  it("offline explanation = rule result + method + history; the guard catches invented figures", () => {
    const facts: Facts = { topic: "Trim Food", result: "Food is ৳4,500 so far.", howItWorks: "Compares with your average.", history: [seriesFacts(food, seriesStats(food, 9, 30)!, 9)], nextStep: "Set a cap." };
    const offline = composeOffline(facts);
    expect(offline.summary).toBe("Food is ৳4,500 so far.");
    expect(offline.points[0]).toBe("Compares with your average.");
    expect(unknownFigures(offline, facts)).toEqual([]);
    expect(unknownFigures({ summary: "You could save ৳2,999 (12%).", points: ["Average ৳10,500."], nextStep: "" }, facts)).toEqual(["৳2,999", "12%"]);
    // A comma or full stop right after an amount is punctuation, not part of the number.
    expect(unknownFigures({ summary: "You averaged ৳10,500, and spent ৳4,500.", points: [], nextStep: "" }, facts)).toEqual([]);
  });
});
