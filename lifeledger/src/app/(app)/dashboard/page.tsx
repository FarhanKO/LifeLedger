// Member 1 · Farhan — Cash-Flow Analysis & Financial Health Dashboard, with the shared Insights Engine
// (Safe to Spend, Things to Know, Suggestions). Every figure comes from the cashflow and insights services.
// Layout follows "headline first": each card shows one big number and a sentence; the breakdowns sit behind
// "Show details" (Reveal) and open when the user clicks the number, or all at once in Detailed view.
// Simple view also hides the explanation sentences (`simple:hidden`), so it shows numbers, titles and actions only.
import Link from "next/link";
import { WeekEnvelope } from "@/components/budget/MoneyFlow";
import { CompareBars } from "@/components/charts/Charts";
import { ExplainButton } from "@/components/dashboard/Explain";
import { NewsReads } from "@/components/dashboard/NewsReads";
import { Suggestions } from "@/components/dashboard/Suggestions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { BUCKET_BAR, Button, Card, Chip, Progress, cx, type Tone } from "@/components/ui/primitives";
import { Reveal, ShowMore } from "@/components/ui/Reveal";
import { monthKey, today } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";
import * as budget from "@/server/modules/budget/service";
import * as cashflow from "@/server/modules/cashflow/service";
import * as consultations from "@/server/modules/consultations/service";
import * as ml from "@/server/modules/ml/service";

const PERIODS = [
  { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" },
  { key: "half", label: "6 months" },
] as const;
const BAR: Record<string, string> = { blue: "bg-blue", amber: "bg-amber", red: "bg-red", green: "bg-green", violet: "bg-violet", neutral: "bg-muted" };
const DOT: Record<string, string> = BAR;
const STABILITY_TONE: Record<string, Tone> = { Stable: "green", Variable: "amber", Volatile: "red" };

type Search = { month?: string; period?: string };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await pageUser();
  const q = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(q.month ?? "") ? q.month : undefined;
  const period = PERIODS.some((p) => p.key === q.period) ? (q.period as cashflow.Period) : "month";

  const [flow, trend, pattern, forecast, health, insight, plan, news, newsStatus, model, money] = await Promise.all([
    cashflow.analysis(user.id, month, period),
    cashflow.trend(user.id, 6),
    cashflow.patterns(user.id),
    cashflow.forecast(user.id),
    cashflow.health(user.id),
    insights.dashboard(user.id),
    consultations.dashboardPlan(user.id),
    insights.newsFor(user.id, 12),
    insights.newsStatus(),
    ml.insight(user.id).catch(() => ({ ready: false as const, reason: "The forecast models could not be loaded right now." })),
    budget.moneyFlow(user.id, monthKey(today())).catch(() => null), // this week's envelope (no budget this month → none)
  ]);
  const safe = insight.safeToSpend;
  const link = (m: string, p: string) => `/dashboard?month=${m}&period=${p}`;
  const incomeTotal = Math.max(1, flow.totals.income.amount);
  // Health summary: how many indicators are green / amber / red, and the one to work on first (red before amber).
  const healthCount = { green: 0, amber: 0, red: 0 };
  for (const h of health.indicators) if (h.tone in healthCount) healthCount[h.tone as keyof typeof healthCount]++;
  const worst = health.indicators.find((h) => h.tone === "red") ?? health.indicators.find((h) => h.tone === "amber");

  return (
    <>
      <TopBar search="Search transactions, insights…" initials={initials(user.name)} />
      <PageHeader
        title="Dashboard"
        subtitle="Where your money comes from, where it goes, and how healthy it is"
        actions={
          <>
            <Button variant="soft" icon="ai" href="/assistant">Ask about my money</Button>
            <Button variant="primary" icon="plus" href="/transactions">Add transaction</Button>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        {/* Safe to Spend */}
        <Card hero className="!p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption !text-secondary">Safe to spend until {safe.paydayLabel}</p>
            <Chip tone="ink">{safe.daysToPayday} days to payday</Chip>
          </div>
          <p className="mt-2 flex flex-wrap items-baseline gap-3">
            <span className={cx("num text-[40px] font-bold leading-none", safe.amount <= 0 && "text-red")}>{safe.amountText}</span>
            {safe.amount > 0 && <span className="text-sm text-nav">≈ {safe.perDayText} a day</span>}
          </p>
          <p className="mt-3 max-w-xl text-sm leading-6 text-nav simple:hidden">{safe.text}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <ExplainButton subject="safe" itemKey="safe" />
          </div>
          <Reveal label="How this is worked out" hideLabel="Hide the working" className="mt-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {safe.parts.map((p) => (
                <div key={p.label} className="flex items-center justify-between gap-3 rounded-[14px] bg-white/70 px-3.5 py-2.5 text-[13px]">
                  <span className="text-nav">{p.label}</span>
                  <b className="num whitespace-nowrap">{p.sign} {p.text}</b>
                </div>
              ))}
            </div>
          </Reveal>
        </Card>

        {/* Things to Know */}
        <Card>
          <h2 className="text-lg font-semibold">Things to know</h2>
          {insight.thingsToKnow.length === 0 && <p className="mt-3 text-sm text-secondary">Nothing needs your attention today.</p>}
          <ShowMore
            className="mt-3 space-y-2"
            initial={2}
            noun="more to know"
            items={insight.thingsToKnow.map((t) => (
              <div key={t.key} className="rounded-inner bg-white p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold"><span className={cx("size-2 shrink-0 rounded-full", DOT[t.tone] ?? "bg-blue")} />{t.title}</p>
                <p className="mt-1 text-xs leading-5 text-nav simple:hidden">{t.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {t.link && <Link href={t.link} className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">{t.linkLabel}<Icon name="arrow-right" size={13} /></Link>}
                  <ExplainButton subject="thing" itemKey={t.key} />
                </div>
              </div>
            ))}
          />
        </Card>
      </div>

      {/* At a glance: four headline numbers. Clicking one jumps to its card and opens the breakdown. */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Glance href="#cashflow-details" label={`Left over · ${flow.label}`} value={flow.totals.leftOver.text} tone={flow.totals.leftOver.positive ? "text-green" : "text-red"} sub="after spending and saving" />
        <Glance href="#health-details" label="Health checks" value={`${healthCount.green} of ${health.indicators.length}`} sub="on target" />
        <Glance href="#month-end-details" label="End of month" value={forecast.closingText} tone={forecast.negative ? "text-red" : undefined} sub="expected in your wallets" />
        {model.ready
          ? <Glance href="#ml-details" label="Overspend risk" value={`${model.risk.pct}%`} sub={model.risk.band} />
          : <Glance href="#patterns" label="Spending patterns" value={String(pattern.items.length)} sub="things we noticed" />}
      </div>

      {/* This week's envelope, from the Budget's 3 steps (pay yourself first → must-pays → weekly envelopes) */}
      {money && <WeekEnvelope flow={money} />}

      {/* Suggestions */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Suggestions for you</h2>
          <span className="text-xs text-secondary simple:hidden" title="Ranked by impact and urgency · your 👍 / 👎 change the order">Most important first</span>
        </div>
        <Suggestions items={insight.suggestions} />
      </Card>

      {/* Cash-flow analysis */}
      <Card className="mt-4">
        <div id="cashflow" className="flex scroll-mt-24 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Cash flow · {flow.label}</h2>
            <p className="text-xs text-secondary simple:hidden">Income by source and where it went, by bucket</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={link(flow.prev, period)} className="grid size-9 place-items-center rounded-full bg-white" aria-label="Previous period"><Icon name="chevron-left" size={16} /></Link>
            {flow.next ? <Link href={link(flow.next, period)} className="grid size-9 place-items-center rounded-full bg-white" aria-label="Next period"><Icon name="chevron-right" size={16} /></Link> : <span className="grid size-9 place-items-center rounded-full bg-white/50 text-muted"><Icon name="chevron-right" size={16} /></span>}
            <div className="flex rounded-full bg-white p-1">
              {PERIODS.map((p) => (
                <Link key={p.key} href={link(flow.month, p.key)} className={cx("rounded-full px-3 py-1.5 text-xs font-semibold", p.key === period ? "bg-ink text-white" : "text-nav")}>{p.label}</Link>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Income" value={flow.totals.income.text} sub={flow.vsPrevious.incomePct === null ? "—" : `${flow.vsPrevious.incomePct > 0 ? "+" : ""}${flow.vsPrevious.incomePct}% ${flow.compareLabel}`} />
          <Stat label="Spent" value={flow.totals.spent.text} sub={flow.vsPrevious.spentPct === null ? "—" : `${flow.vsPrevious.spentPct > 0 ? "+" : ""}${flow.vsPrevious.spentPct}% ${flow.compareLabel}`} />
          <Stat label="Saved" value={flow.totals.saved.text} sub="Savings + goals" />
          {/* Left over after spending AND saving: the same "surplus" the Transactions page shows. */}
          <Stat label="Left over" value={flow.totals.leftOver.text} sub={`${flow.vsPrevious.leftOverText} ${flow.compareLabel}`} tone={flow.totals.leftOver.positive ? "text-green" : "text-red"} />
        </div>

        <Reveal id="cashflow-details" label="Where it came from and where it went" hideLabel="Hide the breakdown" className="mt-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-inner bg-white p-4">
            <p className="caption">Money in</p>
            {flow.flow.sources.length === 0 && <p className="mt-2 text-sm text-secondary">No income recorded in this period.</p>}
            <div className="mt-3 space-y-3">
              {flow.flow.sources.map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between text-[13px]"><span>{s.name}</span><b className="num">{s.text}</b></div>
                  <Progress value={s.percent} className="mt-1.5 h-2 !bg-card" />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-inner bg-white p-4">
            <p className="caption">Money out</p>
            <div className="mt-3 space-y-3">
              {flow.flow.outflows.map((o) => (
                <div key={o.name}>
                  <div className="flex justify-between text-[13px]"><span className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", BAR[o.tone])} />{o.name}</span><b className="num">{o.text}</b></div>
                  <Progress value={(o.amount / incomeTotal) * 100} className="mt-1.5 h-2 !bg-card" barClass={BAR[o.tone]} />
                </div>
              ))}
            </div>
          </div>
        </div>
        {flow.note && <p className="mt-3 flex items-start gap-1.5 text-xs text-nav"><Icon name="info" size={13} className="mt-0.5 shrink-0" />{flow.note}</p>}

        {flow.categories.length > 0 && (
          <div className="mt-4 rounded-inner bg-white p-4">
            <p className="caption">Top categories</p>
            <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {flow.categories.map((c) => (
                <div key={c.name} className="flex items-center gap-2 text-[13px]">
                  <span className={cx("size-2 shrink-0 rounded-full", c.bucket ? BUCKET_BAR[c.bucket] : "bg-muted")} />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-secondary">{c.percent}%</span>
                  <b className="num w-24 text-right">{c.text}</b>
                </div>
              ))}
            </div>
          </div>
        )}
        </Reveal>
      </Card>

      {/* Health indicators */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Financial health · {health.label}</h2>
          <div className="flex flex-wrap gap-1.5">
            <Chip tone="green" dot>{healthCount.green} on target</Chip>
            {healthCount.amber > 0 && <Chip tone="amber" dot>{healthCount.amber} close</Chip>}
            {healthCount.red > 0 && <Chip tone="red" dot>{healthCount.red} need work</Chip>}
          </div>
        </div>
        {worst && <p className="mt-3 text-sm leading-6 text-nav">Focus on <b className="text-primary">{worst.label.toLowerCase()}</b>: {worst.valueText} now, target {worst.target}.</p>}
        <Reveal id="health-details" label={`See all ${health.indicators.length} checks`} hideLabel="Hide the checks" className="mt-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {health.indicators.map((h) => (
            <div key={h.key} className="rounded-inner bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-nav">{h.label}</span>
                <Chip tone={h.tone as Tone} dot>{h.tone === "green" ? "On target" : h.tone === "amber" ? "Close" : h.tone === "red" ? "Needs work" : "—"}</Chip>
              </div>
              <p className="num mt-2 text-2xl font-bold">{h.valueText}</p>
              <p className="mt-1 text-xs text-secondary">Target {h.target} · {h.detail}</p>
            </div>
          ))}
        </div>
        </Reveal>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Trend */}
        <Card>
          <h2 className="text-lg font-semibold">Income vs spending · 6 months</h2>
          <div className="mt-3">
            <CompareBars data={trend.map((t) => ({ x: t.label, income: t.income, spent: t.spent }))} series={[{ key: "income", label: "Income", color: "ink" }, { key: "spent", label: "Spent", color: "grey" }]} />
          </div>
          <div className="mt-2 flex gap-4 text-xs text-nav">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-ink" />Income</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-muted" />Spent</span>
          </div>
        </Card>

        {/* Forecast */}
        <Card>
          <h2 className="text-lg font-semibold">End-of-month forecast</h2>
          <p className={cx("num mt-3 text-[32px] font-bold leading-none", forecast.negative && "text-red")}>{forecast.closingText}</p>
          <p className="mt-2 text-sm leading-6 text-nav simple:hidden">{forecast.text}</p>
          <Reveal id="month-end-details" label="How we got this" hideLabel="Hide the working" className="mt-3">
          <div className="space-y-2 text-[13px]">
            <Row label="In your wallets now" value={forecast.walletsText} />
            <Row label="Bills still due this month" value={`− ${forecast.billsDueText}`} />
            <Row label={`Day-to-day spending × ${forecast.daysLeft} days (${forecast.paceText}/day)`} value={`− ${forecast.spendAheadText}`} />
          </div>
          </Reveal>
        </Card>
      </div>

      {/* Machine learning: spending forecast, overspend risk and households like you (models trained on 1,200 households) */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="forecast" className="scroll-mt-24 text-lg font-semibold">Forecast &amp; households like you</h2>
          <Chip tone="violet" dot>Machine learning · Educational</Chip>
        </div>
        {!model.ready ? (
          <p className="mt-3 rounded-inner bg-white p-4 text-sm text-secondary">{model.reason}</p>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 simple:sm:grid-cols-2">
              <div className="rounded-inner bg-white p-4">
                <p className="text-xs text-secondary">Spending forecast · {model.nextMonth.label}</p>
                <p className="num mt-1 text-2xl font-bold">{model.nextMonth.amountText}</p>
                <p className="mt-0.5 text-[11px] text-secondary">{model.nextMonth.changeText}</p>
              </div>
              <div className="rounded-inner bg-white p-4">
                <div className="flex items-center justify-between gap-2"><p className="text-xs text-secondary">Overspend risk</p><Chip tone={model.risk.tone as Tone} dot>{model.risk.band}</Chip></div>
                <p className="num mt-1 text-2xl font-bold">{model.risk.pct}%</p>
                <Progress value={model.risk.pct} className="mt-2 h-1.5 !bg-card" barClass={BAR[model.risk.tone]} />
              </div>
              <div className="rounded-inner bg-white p-4 simple:hidden">
                <p className="text-xs text-secondary">Compared with {model.peers.count} households like you</p>
                <p className="mt-1 text-[13px] leading-5 text-nav">{model.peers.text}</p>
              </div>
            </div>
            <Reveal id="ml-details" label="See the drivers and comparison" hideLabel="Hide the model details" className="mt-4">
            <p className="text-xs text-secondary">{model.model.text}</p>
            <div className="mt-3 grid gap-4 lg:grid-cols-3">
              <div className="rounded-inner bg-white p-4">
                <p className="caption">Spending forecast</p>
                {[model.thisMonth, model.nextMonth].map((f) => (
                  <div key={f.month} className="mt-3 flex items-baseline justify-between gap-2">
                    <span className="text-[13px] text-nav">{f.label}</span>
                    <span className="whitespace-nowrap"><b className="num text-xl">{f.amountText}</b> <span className="text-xs text-secondary">{f.changeText}</span></span>
                  </div>
                ))}
                <p className="mt-2 text-xs text-secondary">Compared with your 3-month average of {model.averageText}</p>
                <ul className="mt-3 space-y-1.5">
                  {model.thisMonth.drivers.map((d) => (
                    <li key={d.label} className="flex items-start justify-between gap-2 text-xs"><span className="text-nav">{d.label}</span><b className={cx("num", d.up ? "text-red" : "text-green")}>{d.changeText}</b></li>
                  ))}
                </ul>
              </div>

              <div className="rounded-inner bg-white p-4">
                <div className="flex items-center justify-between gap-2"><p className="caption">Overspend risk · {model.thisMonth.label}</p><Chip tone={model.risk.tone as Tone} dot>{model.risk.band}</Chip></div>
                <p className="num mt-2 text-[32px] font-bold leading-none">{model.risk.pct}%</p>
                <Progress value={model.risk.pct} className="mt-3 h-2 !bg-card" barClass={BAR[model.risk.tone]} />
                <p className="mt-2 text-xs leading-5 text-nav">{model.risk.text}</p>
                <ul className="mt-3 space-y-1.5">
                  {model.risk.drivers.map((d) => (
                    <li key={d.label} className="flex items-start gap-1.5 text-xs text-nav">
                      <Icon name={d.up ? "trending-up" : "trending-down"} size={14} className={cx("mt-0.5 shrink-0", d.up ? "text-red" : "text-green")} />
                      <span>{d.label} <b className="font-semibold">{d.text}</b></span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-inner bg-white p-4">
                <p className="caption">Households like you · {model.peers.count} nearest</p>
                <div className="mt-3 space-y-3">
                  {model.peers.compare.map((c) => (
                    <div key={c.key}>
                      <div className="flex justify-between text-[13px]"><span>{c.label}</span><span className="text-xs text-secondary"><b className="num text-primary">{c.you}%</b> vs {c.peers}%</span></div>
                      <Progress value={c.you} className="mt-1 h-1.5 !bg-card" barClass={BAR[c.tone]} />
                      <Progress value={c.peers} className="mt-1 h-1.5 !bg-card" barClass="bg-muted" />
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-5 text-nav">{model.peers.text}</p>
                <p className="mt-1 text-[11px] text-secondary">Coloured bar = you · grey = similar households (share of income, last 6 months)</p>
              </div>
            </div>
            </Reveal>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-secondary simple:invisible">{model.model.source}. Estimates, not advice.</span>
              <ExplainButton subject="forecast" itemKey="forecast" />
            </div>
          </>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Patterns */}
        <Card>
          <h2 id="patterns" className="scroll-mt-24 text-lg font-semibold">Spending patterns</h2>
          <ShowMore
            className="mt-3 space-y-2"
            initial={2}
            noun="more patterns"
            items={pattern.items.map((p) => (
              <div key={p.key} className="rounded-inner bg-white p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold"><span className={cx("size-2 rounded-full", DOT[p.tone])} />{p.title}</p>
                <p className="mt-1 text-xs leading-5 text-nav simple:hidden">{p.text}</p>
              </div>
            ))}
          />
        </Card>

        {/* Income stability */}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Income stability</h2>
            {pattern.stability.cvPercent !== null && <Chip tone={STABILITY_TONE[pattern.stability.label]} dot>{pattern.stability.label}</Chip>}
          </div>
          <p className="mt-2 text-sm leading-6 text-nav simple:hidden">{pattern.stability.text}</p>
          <Reveal label="See the last 6 months" hideLabel="Hide the months" className="mt-3">
          <div className="flex h-[120px] items-end justify-between gap-2">
            {pattern.stability.months.map((m) => {
              const max = Math.max(1, ...pattern.stability.months.map((x) => x.income));
              return (
                <div key={m.label} className="flex flex-1 flex-col items-center gap-1 text-[11px] text-secondary">
                  <span className="w-full rounded-md bg-ink" style={{ height: `${Math.max(4, (m.income / max) * 96)}px` }} />
                  {m.label}
                </div>
              );
            })}
          </div>
          {pattern.stability.safeBaselineText && <p className="mt-3 text-xs text-secondary">Safe baseline (lowest month of the last 6): <b className="text-primary">{pattern.stability.safeBaselineText}</b></p>}
          </Reveal>
        </Card>
      </div>

      {/* Counsellor action plan (Module 2 · Shifat) */}
      {plan && (
        <Card className="mt-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Action plan from {plan.counsellor}</h2><Chip tone="ink">{plan.done} of {plan.total} done</Chip></div>
          <Progress value={plan.percent} className="mt-3" barClass="bg-green" />
          <ShowMore
            className="mt-3 space-y-1.5 text-sm"
            initial={3}
            noun="more tasks"
            items={plan.tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2">
                <span className={cx(t.done && "text-secondary line-through")}>{t.title}</span>
                <Chip tone={t.tone as Tone}>{t.due}</Chip>
              </div>
            ))}
          />
          <Button size="sm" variant="soft" icon="chevron-right" className="mt-3" href={`/sessions?id=${plan.bookingId}`}>Open the session</Button>
        </Card>
      )}

      {/* News & reads at the bottom — NewsData.io articles from the last few days, the user's own money topics first */}
      <Card className="mt-4">
        <NewsReads items={news} status={newsStatus} />
      </Card>
    </>
  );
}

/** A headline number that links to its card's breakdown (the link opens the Reveal with that id). */
function Glance({ href, label, value, sub, tone }: { href: string; label: string; value: string; sub: string; tone?: string }) {
  return (
    <a href={href} className="group rounded-[20px] bg-card p-4 transition-colors hover:bg-active sm:p-5">
      <p className="truncate text-xs text-secondary">{label}</p>
      <p className={cx("num mt-1.5 text-[22px] font-bold leading-tight sm:text-[26px]", tone)}>{value}</p>
      <p className="mt-1 flex items-center justify-between gap-1 text-[11px] text-secondary">
        <span className="truncate">{sub}</span>
        <Icon name="chevron-right" size={14} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </p>
    </a>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="rounded-inner bg-white p-4">
      <p className="text-xs text-secondary">{label}</p>
      <p className={cx("num mt-1 text-xl font-bold", tone)}>{value}</p>
      <p className="mt-0.5 text-[11px] text-secondary">{sub}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[12px] bg-white px-3.5 py-2.5">
      <span className="text-nav">{label}</span>
      <b className="num whitespace-nowrap">{value}</b>
    </div>
  );
}
