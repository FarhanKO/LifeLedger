"use client";
// Analytical results of one simulation: summary + sensitivity, KPI cards, 12-month balance chart with the
// safe zone, waterfall, category impact, bills at risk and the recovery tiers (with "Activate Recovery Mode").
// Simple view: the summary, three KPIs, the chart and the recovery totals; the rest opens on "Show details".
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { MoneyLineChart, WaterfallChart } from "@/components/charts/Charts";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { Reveal, ShowMore } from "@/components/ui/Reveal";
import type { Results } from "./types";

const KPI_TEXT: Record<string, string> = { red: "text-red", ink: "text-primary", green: "text-green", amber: "text-amber" };
const TIER_BORDER: Record<string, string> = { red: "border-red", amber: "border-amber", blue: "border-blue" };

export function ShockResults({ results: r, scenarioId, recoveryActive }: { results: Results; scenarioId: string | null; recoveryActive: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const data = r.months.map((x, i) => ({ x: i === r.months.length - 1 ? `${x} ` : x, balance: r.balances[i] }));
  const lowX = data[r.lowest.month].x;

  async function activate() {
    setError("");
    try {
      await api("/api/recovery", { body: { scenarioId } });
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <Card hero>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="lightbulb" size={18} />What this means</h2>
          <Chip tone="violet" dot>{r.summary.label}</Chip>
        </div>
        <p className="mt-2 text-sm leading-6 text-nav">{r.summary.text}</p>
        {r.sensitivity.length > 0 && (
          <Reveal label="What if it's worse or better?" hideLabel="Hide" className="mt-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {r.sensitivity.map((s) => (
                <p key={s.label} className="rounded-inner bg-white p-3 text-xs"><span className="block text-secondary">Sensitivity · {s.label}</span><b>{s.value}</b></p>
              ))}
            </div>
          </Reveal>
        )}
        <p className="mt-3 text-[11px] text-secondary">Written from LifeLedger&apos;s own rules — every number comes from the simulation, not from AI.</p>
      </Card>

      <div>
        <ShowMore
          className="grid grid-cols-2 gap-3 xl:grid-cols-3"
          initial={3}
          noun="more results"
          items={r.kpis.map((k) => (
            <Card key={k.label} className="!p-4">
              <p className="text-xs text-secondary">{k.label}</p>
              <p className={cx("num mt-1 text-xl font-bold", KPI_TEXT[k.tone])}>{k.value}</p>
              <p className="mt-0.5 text-xs text-secondary">{k.sub}</p>
            </Card>
          ))}
        />
      </div>

      {/* The chart opens on hover or click; the lowest point is the headline */}
      <ExpandCard hover>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">12-month balance</h2>
          <Chip tone={r.balances[r.lowest.month] < 0 ? "red" : "neutral"} dot>Lowest {r.lowest.text} · {lowX.trim()}</Chip>
        </div>
        <ExpandLink label="Show the chart" hideLabel="Hide the chart" className="mt-2" />
        <WhenOpen>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-nav">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-ink" />Balance</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-green" />Safe zone {r.safeZoneText}</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-red" />Below zero</span>
          </div>
        <MoneyLineChart
          data={data}
          series={[{ key: "balance", label: "Balance", color: "ink" }]}
          guides={[{ y: r.safeZone, color: "green" }, { y: 0, color: "red" }]}
          marker={{ x: lowX, y: r.balances[r.lowest.month], label: `Lowest ${r.lowest.text}` }}
          height={240}
        />
        </WhenOpen>
      </ExpandCard>

      {r.billsAtRisk && r.billsAtRisk.bills.length > 0 && (
        <p className="flex gap-2 rounded-inner bg-red-bg p-3 text-[13px] text-red">
          <Icon name="alert" size={16} className="shrink-0" />
          Bills at risk in {r.billsAtRisk.month}: {r.billsAtRisk.bills.map((b) => `${b.name} ${b.amountText}`).join(" · ")}
        </p>
      )}

      <Card className="!py-4">
      <Reveal label="Where the money goes and which categories are hit" hideLabel="Hide the breakdown">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-inner bg-white p-4">
          <h2 className="text-base font-semibold">Where the balance goes · 12 months</h2>
          <WaterfallChart steps={r.waterfall} height={200} />
        </div>
        <div className="rounded-inner bg-white p-4">
          <h2 className="text-base font-semibold">Category impact</h2>
          <p className="text-xs text-secondary">The year&apos;s money pressure by category — shocks in red</p>
          <div className="mt-3 space-y-2.5">
            {r.categoryImpact.map((c) => (
              <div key={c.label} className="text-xs">
                <div className="flex justify-between"><span className={c.shock ? "font-semibold text-red" : "text-nav"}>{c.label}</span><span className="num">{c.amountText} · {c.percent}%</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-card"><div className={cx("h-full rounded-full", c.shock ? "bg-red" : "bg-ink")} style={{ width: `${Math.max(2, c.percent)}%` }} /></div>
              </div>
            ))}
          </div>
          {r.goalDelays.length > 0 && (
            <p className="mt-3 text-xs text-nav"><b>Emergency fund &amp; goals:</b> {r.goalDelays.map((g) => `${g.name} +${g.months} months`).join(" · ")}</p>
          )}
        </div>
      </div>
      </Reveal>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Recovery planner</h2>
          <Chip tone="green" dot>Defers {r.recovery.freedText} / month</Chip>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
          {r.recovery.tiers.map((t) => (
            <div key={t.tier} className={cx("rounded-inner border-l-4 bg-white p-4", TIER_BORDER[t.tone])}>
              <p className="text-sm font-semibold">{t.title}</p>
              <p className="text-xs text-secondary">{t.totalText} / month · {t.items.length} items</p>
            </div>
          ))}
        </div>
        <Reveal label="See what to keep, cut and pause" hideLabel="Hide the items" className="mt-3">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            {r.recovery.tiers.map((t) => (
              <ul key={t.tier} className="space-y-1 rounded-inner bg-white p-4 text-xs text-nav">
                <li className="mb-1.5 font-semibold text-primary">{t.title}</li>
                {t.items.map((x) => <li key={x.name} className={cx(x.action !== "KEEP" && "font-medium text-primary")}>{x.text}</li>)}
              </ul>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-xs text-nav">{r.recovery.nextSteps.map((s) => <li key={s} className="flex gap-2"><Icon name="chevron-right" size={14} className="shrink-0" />{s}</li>)}</ul>
        </Reveal>
        {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {recoveryActive ? (
            <Chip tone="amber" dot>Recovery Mode is on — turn it off or undo it above</Chip>
          ) : (
            <Button variant="primary" size="sm" icon="shield" disabled={!scenarioId} onClick={activate} title={scenarioId ? "" : "Save the scenario first"}>Activate Recovery Mode</Button>
          )}
          <Button size="sm" icon="alert" href="/emergency-help?type=DEBT">Emergency help · where to get help</Button>
        </div>
      </Card>
    </div>
  );
}
