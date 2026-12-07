// "Explain this" — pure rules (no database, no AI). They analyse the user's own monthly history and turn it
// into facts and plain sentences. Claude may reword these facts (ai/explain.ts), but every figure comes from here,
// and the same facts produce the offline explanation when Claude is off or fails.
import { formatBDT, type Paisa } from "@/server/core/money";

/**
 * One monthly series, oldest first; the last month is the current one (only partly over).
 * `toDate` = the total up to the same day of the month, so this month can be compared fairly with earlier ones.
 */
export type Series = { label: string; project: boolean; months: { label: string; value: Paisa; toDate: Paisa }[] };

export type SeriesStats = {
  months: number; // complete months with data
  avg: Paisa; min: { label: string; value: Paisa }; max: { label: string; value: Paisa };
  slope: Paisa; // change per month along a straight trend line (least squares)
  trend: "rising" | "falling" | "steady";
  nextMonth: Paisa; // where the trend line points for a full month now
  sameDayAvg: Paisa; // what earlier months usually had by this day of the month
  current: Paisa; // this month so far
  currentFull: Paisa; // this month by month-end, at the pace earlier months show (= current when project is false)
  vsAvgPct: number | null; // currentFull compared with the average, in %
};

/** Statistics need plain numbers; the results go back to money rounded to whole taka. */
const taka = (paisa: number): Paisa => BigInt(Math.round(paisa / 100)) * 100n;

/**
 * Statistics over the complete months. Months before the history starts (nothing recorded) are skipped.
 * This month is projected with the user's own rhythm: if earlier months had spent 60% of their total by this day,
 * this month's total so far is 60% of its likely full total. Without that history it falls back to a straight daily pace.
 */
export function seriesStats(s: Series, dayOfMonth: number, daysInMonth: number): SeriesStats | null {
  const all = s.months.slice(0, -1);
  const firstWithData = all.findIndex((m) => m.value !== 0n);
  const full = firstWithData === -1 ? [] : all.slice(firstWithData);
  const cur = s.months.at(-1) ?? { label: "", value: 0n, toDate: 0n };
  if (full.length < 2) return null;
  const n = full.length;
  const ys = full.map((m) => Number(m.value));
  const avg = ys.reduce((a, b) => a + b, 0) / n;
  // Least-squares slope over x = 0..n-1: Σ(x−x̄)(y−ȳ) / Σ(x−x̄)².
  const xMean = (n - 1) / 2;
  const slope = ys.reduce((a, y, x) => a + (x - xMean) * (y - avg), 0) / ys.reduce((a, _, x) => a + (x - xMean) ** 2, 0);
  const nextMonth = Math.max(0, avg + slope * (n - xMean)); // x = n is the current month
  // A slope under 3% of the average a month counts as steady (normal month-to-month noise).
  const trend = avg === 0 || Math.abs(slope) < 0.03 * avg ? "steady" : slope > 0 ? "rising" : "falling";

  const sumFull = ys.reduce((a, b) => a + b, 0);
  const sumToDate = full.reduce((a, m) => a + Number(m.toDate), 0);
  const current = Number(cur.value);
  let currentFull = current;
  if (s.project) currentFull = sumToDate > 0 ? (current * sumFull) / sumToDate : (current * daysInMonth) / Math.max(1, dayOfMonth);

  const byValue = [...full].sort((a, b) => Number(a.value - b.value));
  return {
    months: n, avg: taka(avg), min: { label: byValue[0].label, value: byValue[0].value }, max: { label: byValue[n - 1].label, value: byValue[n - 1].value },
    slope: taka(slope), trend, nextMonth: taka(nextMonth), sameDayAvg: taka(sumToDate / n),
    current: cur.value, currentFull: taka(currentFull),
    vsAvgPct: avg === 0 ? null : Math.round(((currentFull - avg) / avg) * 100),
  };
}

/** The history facts for one series, every figure already written as text (this is what Claude may quote). */
export function seriesFacts(s: Series, st: SeriesStats, dayOfMonth: number) {
  const name = s.label.toLowerCase();
  const lines = [
    `Over the last ${st.months} months your ${name} averaged ${formatBDT(st.avg)} a month (lowest ${formatBDT(st.min.value)} in ${st.min.label}, highest ${formatBDT(st.max.value)} in ${st.max.label}).`,
    st.trend === "steady"
      ? "It has stayed fairly steady from month to month."
      : `It has been ${st.trend} by about ${formatBDT(st.slope < 0n ? -st.slope : st.slope)} a month.`,
  ];
  const pct = st.vsAvgPct;
  const compare = pct === null || Math.abs(pct) < 5 ? "close to your average" : `${Math.abs(pct)}% ${pct > 0 ? "above" : "below"} your average`;
  if (s.project) {
    lines.push(`By day ${dayOfMonth} of earlier months you usually had ${formatBDT(st.sameDayAvg)}; this month it is ${formatBDT(st.current)}.`);
    lines.push(`At your usual rhythm this month would end near ${formatBDT(st.currentFull)} — ${compare}.`);
  } else {
    lines.push(`This month so far: ${formatBDT(st.current)} (${compare}).`);
  }
  if (st.trend !== "steady") lines.push(`If the trend continues, a straight trend line points to about ${formatBDT(st.nextMonth)} for a full month.`);
  return {
    name: s.label,
    months: s.months.map((m, i) => ({ month: m.label, amount: formatBDT(m.value), current: i === s.months.length - 1 })),
    averageText: formatBDT(st.avg),
    sentences: lines,
  };
}

export type Facts = {
  topic: string; // what is being explained (no names, phone or account numbers)
  result: string; // the rule's own sentence, unchanged
  howItWorks: string; // the general method, from a fixed template
  drivers?: string[]; // what a machine-learning model found (each input and its effect), when one is involved
  history: ReturnType<typeof seriesFacts>[];
  nextStep: string;
};

export type Explanation = { summary: string; points: string[]; nextStep: string };

/** The offline (rule-based) explanation: the rule's result, how it works, then the history analysis. */
export function composeOffline(f: Facts): Explanation {
  return {
    summary: f.result,
    points: [f.howItWorks, ...(f.drivers ?? []), ...f.history.flatMap((h) => h.sentences)].slice(0, 8),
    nextStep: f.nextStep,
  };
}

/** Amounts (৳…) and percentages written in a text. */
function figures(text: string): string[] {
  // "৳1,09,900" or "৳57,400.50" (digits in comma groups, so a comma after the number is not part of it) or "43%".
  return text.match(/৳\d+(?:,\d+)*(?:\.\d+)?|\d+(?:\.\d+)?%/g) ?? [];
}

/**
 * The guard on Claude's text: every amount and percentage it writes must already be in the facts.
 * Returns the figures that are not (empty = safe to show).
 */
export function unknownFigures(e: Explanation, facts: Facts): string[] {
  const known = new Set(figures(JSON.stringify(facts)));
  return figures([e.summary, ...e.points, e.nextStep].join(" ")).filter((x) => !known.has(x));
}
