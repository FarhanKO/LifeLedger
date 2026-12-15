// 05 · Emergency Fund & Cash-Runway Analyzer + Resilience Score (Member 3 · Taufiqur Rahman).
// Every number comes from the emergency service, which reads the assessment and the tracker.
// Each card shows its headline; pointing at it opens the rest, a click keeps it open, another click closes it.
import { MoneyLineChart } from "@/components/charts/Charts";
import { Gauge } from "@/components/charts/Gauge";
import { FundButton } from "@/components/emergency/FundActions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, Progress, cx } from "@/components/ui/primitives";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { monthKey, today } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as emergency from "@/server/modules/emergency/service";
import * as tracker from "@/server/modules/tracker/service";

const TEXT: Record<string, string> = { red: "text-red", amber: "text-amber", green: "text-green" };
const DOT: Record<string, string> = { red: "bg-red", amber: "bg-amber", green: "bg-green", blue: "bg-blue" };
const BAR: Record<string, string> = { amber: "bg-amber", ink: "bg-ink" };

export default async function EmergencyFundPage() {
  const user = await pageUser();
  const ef = await loadFund(user.id);
  const wallets = (await tracker.listWallets(user.id)).wallets;

  const header = (
    <>
      <TopBar search="Search savings, scenarios…" initials={initials(user.name)} />
      <PageHeader
        title="Emergency fund & runway"
        subtitle="A target built for your life — not a fixed rule"
        actions={ef && (
          <>
            <Button variant="soft" icon="zap" href="/shock-simulator">Test a shock</Button>
            <FundButton kind="explain" />
            <FundButton kind="add" wallets={wallets} suggested={ef.monthlyNeeded} />
          </>
        )}
      />
    </>
  );
  if (!ef) {
    return (
      <>
        {header}
        <Card className="mt-6 grid place-items-center gap-3 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-[16px] bg-white"><Icon name="shield" size={26} /></span>
          <p className="max-w-sm text-sm text-secondary">Your target depends on your dependents, income type and essential spending. Finish the financial assessment and it appears here.</p>
          <Button variant="primary" icon="arrow-right" href="/onboarding">Start the assessment</Button>
        </Card>
      </>
    );
  }

  // Chart rows: one per month, a value per income scenario (null once the money has run out).
  const data = ef.labels.map((x, m) => ({ x, continues: ef.paths.continues[m], half: ef.paths.half[m], stops: ef.paths.stops[m] }));
  const stops = ef.scenarios.find((s) => s.key === "stops")!;
  const outIndex = stops.months === null ? -1 : Math.min(12, Math.round(stops.months));

  return (
    <>
      {header}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        <ExpandCard hero hover className="!p-7">
          <div className="flex items-start justify-between gap-3">
            <p className="caption !text-secondary">{ef.ownTarget ? "Your own emergency-fund target" : "Your emergency-fund target"}</p>
            <FundButton kind="target" size="sm" className="!h-8 shrink-0 !px-3 !text-xs"
              plan={{ target: ef.target, suggested: ef.suggested, suggestedText: ef.suggestedText, ownTarget: ef.ownTarget, planMonths: ef.planMonths }} />
          </div>
          <p className="mt-2 flex flex-wrap items-baseline gap-3">
            <span className="num text-[40px] font-bold leading-none">{ef.targetText}</span>
            <span className="text-sm text-nav">{ef.ownTarget ? `Suggested ${ef.suggestedText} (${ef.months.total} months × ${ef.essentialsText})` : `= ${ef.months.total} months × ${ef.essentialsText} essentials`}</span>
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
            <Formula big={`${ef.months.base} months`} small="Base" />
            <span className="text-secondary">+</span>
            <Formula big={`${ef.months.forDependents} months`} small={`${ef.dependents} dependent${ef.dependents === 1 ? "" : "s"}`} />
            <span className="text-secondary">+</span>
            <Formula big={`${ef.months.forIrregular} months`} small={ef.irregular ? "Irregular income" : "Regular income"} />
            <span className="text-secondary">=</span>
            <span className="rounded-[14px] bg-ink px-3.5 py-2 text-white"><b className="block text-sm">{ef.months.total} months</b>Your target</span>
          </div>
          <div className="mt-6 flex justify-between text-[15px] font-semibold"><span>Saved {ef.savedText}</span><span>{ef.savedPercent}%</span></div>
          <Progress value={ef.savedPercent} className="mt-2 h-3" />
          <div className="mt-5 grid grid-cols-1 gap-4 text-xs text-secondary sm:grid-cols-3">
            <p>Gap<b className="num mt-1 block text-lg text-primary">{ef.gapText}</b></p>
            <p>Monthly saving needed<b className="num mt-1 block text-lg text-primary">{ef.monthlyNeededText} for {ef.planMonths} months</b></p>
            <p>Ready by<b className="mt-1 block text-lg text-primary">{ef.readyBy}</b></p>
          </div>
          {/* Where the numbers come from: hidden until the card is opened */}
          <WhenOpen>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/70 pt-4 text-[11px] text-nav">
              <span className="flex items-center gap-1.5"><Icon name="info" size={13} />From {ef.sources.assessment}</span>
              <span>Wallets {ef.sources.wallets} · saved last 30 days {ef.sources.monthlySaving} (Transactions)</span>
              <FundButton kind="opening" opening={ef.openingBalance} size="sm" className="!h-7 !px-2.5 !text-xs" />
            </div>
          </WhenOpen>
        </ExpandCard>

        <ExpandCard hover>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Resilience score</h2>
            {ef.score.change !== null && <Chip tone={ef.score.change >= 0 ? "green" : "red"} dot>{ef.score.change >= 0 ? "+" : ""}{ef.score.change} vs {ef.score.lastLabel}</Chip>}
          </div>
          <Gauge value={ef.score.value} label={`${ef.score.band.name} · ${ef.score.band.from}–${ef.score.band.to}`} labelClass="fill-blue" />
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-nav">
            {ef.bands.map((b) => <span key={b.name} className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", DOT[b.tone])} />{b.name}</span>)}
          </div>
          <ExpandLink label="Why this score?" hideLabel="Hide" className="mt-3" />
          <WhenOpen>
            <p className="mt-2 text-[13px] leading-5 text-nav">{ef.score.why}</p>
            <p className="mt-2 text-xs text-secondary">Saved monthly · next snapshot {ef.score.nextSnapshot}</p>
          </WhenOpen>
        </ExpandCard>

        <ExpandCard hover>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Cash runway if income changes</h2>
            <Chip dot>Liquid savings {ef.liquidText}</Chip>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {ef.scenarios.map((s) => (
              <div key={s.key} className="rounded-inner bg-white p-4">
                <p className="flex items-center gap-1.5 text-xs text-nav"><span className={cx("size-2 rounded-full", DOT[s.tone])} />{s.label}</p>
                <p className={cx("mt-2 text-xl font-semibold", TEXT[s.tone])}>{s.headline}</p>
                <p className="mt-1 text-xs text-secondary">{s.sub}</p>
              </div>
            ))}
          </div>
          <ExpandLink label="Show the 12-month chart" hideLabel="Hide the chart" className="mt-4" />
          <WhenOpen>
          <div className="mt-4">
            <MoneyLineChart
              data={data}
              series={[
                { key: "continues", label: "Continues", color: "ink" },
                { key: "half", label: "Falls 50%", color: "amber", dashed: true },
                { key: "stops", label: "Stops", color: "red" },
              ]}
              guides={[{ y: ef.safeZone, color: "green" }]}
              marker={outIndex > 0 && stops.outOfCash ? { x: ef.labels[outIndex], y: 0, label: `Out of cash · ${stops.outOfCash}` } : undefined}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-nav">
            <Legend color="bg-ink" label="Continues" /><Legend color="bg-amber" label="Falls 50%" /><Legend color="bg-red" label="Stops" /><Legend color="bg-green" label="Safe zone · 1 month" />
          </div>
          </WhenOpen>
        </ExpandCard>

        <ExpandCard hover>
          <h2 className="text-lg font-semibold">What drives your score</h2>
          <ExpandLink label={`See the ${ef.score.drivers.length} parts and the last 6 months`} hideLabel="Hide the breakdown" className="mt-3" />
          <WhenOpen className="pt-3">
          <div className="space-y-4">
            {ef.score.drivers.map((d) => (
              <div key={d.label}>
                <div className="flex justify-between text-[13px]"><span>{d.label} · weight {d.weight}%</span><b>{d.points.toFixed(1)} pts</b></div>
                <Progress value={(d.points / d.weight) * 100} className="mt-1.5 h-1.5" barClass={BAR[d.tone]} />
              </div>
            ))}
          </div>
          <div className="mt-5 flex h-[120px] items-end justify-between gap-2">
            {ef.score.history.map((h, i, all) => (
              <div key={h.month + i} className="flex flex-1 flex-col items-center gap-1 text-[11px] text-secondary">
                <span className="text-primary">{h.score}</span>
                <span className={cx("w-full rounded-md", i === all.length - 1 ? "bg-ink" : "bg-active")} style={{ height: `${Math.max(6, h.score * 0.8)}px` }} />
                {h.month}
              </div>
            ))}
          </div>
          </WhenOpen>
          <div className="mt-4 rounded-inner bg-ink p-4 text-white">
            <p className="flex items-center gap-2 text-sm font-semibold"><Icon name="zap" size={16} />Best single action</p>
            <p className="mt-1.5 text-xs leading-5 text-white/80">{ef.bestAction.text}</p>
            {ef.bestAction.key === "SAVE_MORE" && <FundButton kind="auto" wallets={wallets} suggested={3000} size="sm" className="mt-3" />}
            {ef.bestAction.key === "CUT_SPENDING" && <Button size="sm" className="mt-3" href="/budget">Review the budget</Button>}
            {ef.bestAction.key === "PAY_DEBT" && <Button size="sm" className="mt-3" href="/transactions">Plan an extra payment</Button>}
          </div>
        </ExpandCard>
      </div>
    </>
  );
}

function Formula({ big, small }: { big: string; small: string }) {
  return <span className="rounded-[14px] bg-white px-3.5 py-2 text-secondary"><b className="block text-sm text-primary">{big}</b>{small}</span>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span className={cx("h-0.5 w-4 rounded", color)} />{label}</span>;
}

const BAND_TONE: Record<string, string> = { Fragile: "red", Vulnerable: "amber", Stable: "blue", Resilient: "green" };
const RUNWAY_TONE: Record<string, string> = { stops: "red", half: "amber", continues: "green" };
const DRIVER_TONE: Record<string, string> = { runway: "amber", savings: "ink", dti: "ink", stability: "amber" };

/** Fund + runway + score + history, shaped for this screen (null until the assessment exists). */
async function loadFund(userId: string) {
  const fund = await emergency.overview(userId).catch(() => null);
  if (!fund) return null;
  const [run, sc, hist] = await Promise.all([emergency.runway(userId), emergency.score(userId), emergency.history(userId)]);
  // The "stops" line drops to zero in the month the money runs out, then ends.
  const paths = Object.fromEntries(run.scenarios.map((s) => {
    const firstEmpty = s.path.indexOf(null);
    return [s.key, s.path.map((v, i) => (i === firstEmpty ? 0 : v))];
  })) as Record<"stops" | "half" | "continues", (number | null)[]>;
  // "Why this score?": the strongest and weakest of the four parts, by share of their points (from the rules, no AI).
  const share = (c: (typeof sc.components)[number]) => c.points / c.weight;
  const ranked = [...sc.components].sort((a, b) => share(b) - share(a));
  const [best, worst] = [ranked[0], ranked[ranked.length - 1]];
  const why = `${sc.score} puts you in ${sc.band.name} (${sc.band.from}–${sc.band.to}). Your strongest part is ${best.label.toLowerCase()} — ${best.points.toFixed(1)} of ${best.weight} points. `
    + `The weakest is ${worst.label.toLowerCase()} — ${worst.points.toFixed(1)} of ${worst.weight} points — so that is where your score can grow most.`;
  const monthLabel = (m: string | null) => (m ? new Date(`${m}-01T00:00:00Z`).toLocaleString("en-GB", { month: "long", timeZone: "UTC" }) : "");
  return {
    ...fund,
    labels: run.labels,
    paths,
    safeZone: run.safeZone,
    scenarios: run.scenarios.map((x) => ({ ...x, tone: RUNWAY_TONE[x.key] })),
    bands: sc.bands.map((x) => ({ ...x, tone: BAND_TONE[x.name] })),
    bestAction: sc.bestAction,
    score: {
      value: sc.score, band: sc.band, change: sc.change, why, lastLabel: monthLabel(sc.lastMonth), nextSnapshot: sc.nextSnapshot,
      drivers: sc.components.map((c) => ({ label: c.label, weight: c.weight, points: c.points, tone: DRIVER_TONE[c.key] })),
      history: [...hist.filter((h) => h.month < monthKey(today())).map((h) => ({ month: h.label, score: h.score })), { month: run.labels[0], score: sc.score }].slice(-6),
    },
  };
}
