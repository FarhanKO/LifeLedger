"use client";
// Planned vs spent, one pair of bars per priority group of this month's budget.
// The numbers are the budget's own lines (read from the database by budget.service.getBudget); this file only
// adds them up per group and draws them. Light bar = planned, solid bar = spent; a red "+x%" marks a group over plan,
// and the line under the title names each single line that is over.
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { lakhTick } from "@/components/charts/Charts";
import { Card } from "@/components/ui/primitives";
import { formatTaka } from "@/server/core/money";
import type { Budget } from "./types";

// Each priority group in its bucket colour (solid for spent, soft for planned). Fixed obligations use ink.
const GROUP_STYLE: Record<number, { short: string; solid: string; soft: string }> = {
  1: { short: "Fixed", solid: "#14161F", soft: "#E3E8F2" },
  2: { short: "Essentials", solid: "#3B6FE0", soft: "#DCE6FA" },
  3: { short: "Savings", solid: "#16A34A", soft: "#DCF5E5" },
  4: { short: "Debt", solid: "#E5484D", soft: "#FDE4E4" },
  5: { short: "Goals", solid: "#7C5CE0", soft: "#ECE6FD" },
  6: { short: "Fun", solid: "#D97706", soft: "#FDF0D5" },
};
const UNPLANNED = { short: "Unplanned", solid: "#E5484D", soft: "#FDE4E4" };

type Row = { x: string; name: string; planned: number; spent: number; solid: string; soft: string; overText: string };

/** Turns the budget's groups into one chart row each (plus an "Unplanned" row when money went to categories with no line). */
export function chartRows(b: Pick<Budget, "groups" | "unplanned">): Row[] {
  const rows: Row[] = b.groups.map((g) => {
    const style = GROUP_STYLE[g.no];
    const planned = g.lines.reduce((sum, l) => sum + l.planned, 0);
    const spent = g.lines.reduce((sum, l) => sum + l.spent, 0);
    // Shown above the spent bar only when the group went past its plan.
    const overText = planned > 0 && spent > planned ? `+${Math.round(((spent - planned) / planned) * 100)}%` : "";
    return { x: style.short, name: g.name, planned, spent, solid: style.solid, soft: style.soft, overText };
  });
  const unplanned = b.unplanned.reduce((sum, u) => sum + u.amount, 0);
  if (unplanned > 0) rows.push({ x: UNPLANNED.short, name: "Unplanned spending", planned: 0, spent: unplanned, solid: UNPLANNED.solid, soft: UNPLANNED.soft, overText: "" });
  return rows;
}

const taka = (n: number) => formatTaka(Math.round(n));

export function PlanVsSpentChart({ budget: b }: { budget: Budget }) {
  const rows = chartRows(b);
  // Phones: the seven group names do not fit side by side, so they are tilted.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  if (rows.length === 0) return null;
  // The summary names single lines that went over (a group can stay within plan while one of its lines does not).
  const overLines = b.groups.flatMap((g) => g.lines).filter((l) => l.state === "over").map((l) => `${l.name} (+${l.percent - 100}%)`);
  const over = b.unplanned.length ? [...overLines, "Unplanned spending"] : overLines;

  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Planned vs spent</h2>
          <p className="text-[13px] text-secondary">
            {over.length ? `Over plan: ${over.join(", ")}` : `Every line is within its plan · ${b.daysLeft} days left`}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-secondary">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border border-line bg-[#E3E8F2]" />Planned</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-ink" />Spent</span>
        </div>
      </div>
      <div className="mt-3">
        <ResponsiveContainer width="100%" height={narrow ? 250 : 220}>
          <BarChart data={rows} margin={{ top: 20, right: 4, bottom: 0, left: 0 }} barGap={3}>
            <CartesianGrid vertical={false} stroke="#E3E8F2" strokeDasharray="4 4" />
            <XAxis dataKey="x" tick={{ fontSize: 11, fill: "#A5ABBD" }} axisLine={false} tickLine={false} interval={0}
              angle={narrow ? -40 : 0} textAnchor={narrow ? "end" : "middle"} height={narrow ? 56 : 30} />
            <YAxis tick={{ fontSize: 11, fill: "#A5ABBD" }} axisLine={false} tickLine={false} tickFormatter={lakhTick} width={44} />
            <Tooltip
              cursor={{ fill: "#F1F4FA" }}
              formatter={(value, key) => [taka(Number(value)), key === "planned" ? "Planned" : "Spent"]}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ""}
              contentStyle={{ borderRadius: 12, border: "1px solid #E3E8F2", fontSize: 12 }}
            />
            <Bar dataKey="planned" radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.x} fill={r.soft} />)}
            </Bar>
            <Bar dataKey="spent" radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.x} fill={r.solid} />)}
              <LabelList dataKey="overText" position="top" style={{ fontSize: 11, fontWeight: 600, fill: "#E5484D" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
