"use client";
// Recharts wrappers in the Figma style: black line, dashed guides, muted axis labels.
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

const AXIS = { fontSize: 11, fill: "#A5ABBD" };
const COLORS: Record<string, string> = { ink: "#14161F", amber: "#D97706", red: "#E5484D", green: "#16A34A", blue: "#3B6FE0", grey: "#A5ABBD" };

/** ৳ in lakh for axis ticks: 100000 → "৳1L", 50000 → "৳50k". */
export function lakhTick(v: number) {
  if (Math.abs(v) >= 100000) return `৳${(v / 100000).toFixed(v % 100000 === 0 ? 0 : 1)}L`;
  if (Math.abs(v) >= 1000) return `৳${Math.round(v / 1000)}k`;
  return `৳${v}`;
}

type Series = { key: string; label: string; color: string; dashed?: boolean };

export function MoneyLineChart({
  data, series, guides = [], marker, height = 220,
}: {
  data: Record<string, number | string | null>[];
  series: Series[];
  guides?: { y: number; color: string; label?: string }[];
  marker?: { x: string; y: number; label: string };
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="#E3E8F2" strokeDasharray="4 4" />
        <XAxis dataKey="x" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={lakhTick} width={44} />
        {guides.map((g) => (
          <ReferenceLine key={g.y} y={g.y} stroke={COLORS[g.color] ?? g.color} strokeDasharray="5 5" strokeWidth={1.5} />
        ))}
        {series.map((s) => (
          <Line key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[s.color] ?? s.color} strokeWidth={2.5} strokeDasharray={s.dashed ? "7 6" : undefined} dot={false} connectNulls={false} isAnimationActive={false} />
        ))}
        {marker && (
          <ReferenceDot x={marker.x} y={marker.y} r={6} fill="#fff" stroke={COLORS.red} strokeWidth={3}
            label={{ value: marker.label, position: "top", fill: COLORS.red, fontSize: 11 }} />
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Waterfall: each bar floats from the running total (invisible base + visible step). "spend" = normal spending (grey), "down" = a shock (red). */
export function WaterfallChart({ steps, height = 180 }: { steps: { label: string; value: number; kind: "total" | "up" | "down" | "spend" }[]; height?: number }) {
  // Running balance before each step: a total resets it, an up/down step moves it.
  const before = steps.map((_, i) => steps.slice(0, i).reduce((acc, s) => (s.kind === "total" ? s.value : acc + s.value), 0));
  const data = steps.map((s, i) => {
    if (s.kind === "total") return { label: s.label, base: 0, size: s.value, kind: s.kind, text: lakhShort(s.value) };
    const after = before[i] + s.value;
    return { label: s.label, base: Math.min(before[i], after), size: Math.abs(s.value), kind: s.kind, text: `${s.value > 0 ? "+" : "−"}${lakhShort(Math.abs(s.value))}` };
  });
  const fill = (kind: string) => (kind === "total" ? COLORS.ink : kind === "up" ? COLORS.green : kind === "spend" ? "#C4C9D6" : COLORS.red);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 20, right: 4, bottom: 0, left: 4 }}>
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
        <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
        <Bar dataKey="size" stackId="w" radius={[6, 6, 6, 6]} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.label} fill={fill(d.kind)} />)}
          <LabelList dataKey="text" position="top" style={{ fontSize: 11, fontWeight: 600, fill: "#1A1D29" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function lakhShort(v: number) {
  return `${(v / 100000).toFixed(2)}L`;
}

/** Side-by-side bars per month (e.g. income in black vs spending in grey), for the cash-flow trend. */
export function CompareBars({ data, series, height = 200 }: { data: Record<string, number | string>[]; series: Series[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 12, right: 4, bottom: 0, left: 0 }} barGap={4}>
        <CartesianGrid vertical={false} stroke="#E3E8F2" strokeDasharray="4 4" />
        <XAxis dataKey="x" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={lakhTick} width={44} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[s.color] ?? s.color} radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
