// Member 1 · Farhan — Cash-Flow Analysis & Financial Health Dashboard, with the shared Insights Engine
// (Safe to Spend, Things to Know, Suggestions). Every figure comes from the cashflow and insights services.
import Link from "next/link";
import { CompareBars } from "@/components/charts/Charts";
import { ExplainButton } from "@/components/dashboard/Explain";
import { Suggestions } from "@/components/dashboard/Suggestions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { BUCKET_BAR, Button, Card, Chip, Progress, cx, type Tone } from "@/components/ui/primitives";
import { pageUser } from "@/server/engine/policy/auth";
import * as insights from "@/server/engine/insights/service";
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

  const [flow, trend, pattern, forecast, health, insight, plan, news, model] = await Promise.all([
    cashflow.analysis(user.id, month, period),
    cashflow.trend(user.id, 6),
    cashflow.patterns(user.id),
    cashflow.forecast(user.id),
    cashflow.health(user.id),
    insights.dashboard(user.id),
    consultations.dashboardPlan(user.id),
    insights.newsFor(user.id),
    ml.insight(user.id).catch(() => ({ ready: false as const, reason: "The forecast models could not be loaded right now." })),
  ]);
  const safe = insight.safeToSpend;
  const link = (m: string, p: string) => `/dashboard?month=${m}&period=${p}`;
  const incomeTotal = Math.max(1, flow.totals.income.amount);

  return (
    <>
      <TopBar search="Search transactions, insights…" initials={initials(user.name)} />
      <PageHeader
        title="Dashboard"
        subtitle="Where your money comes from, where it goes, and how healthy it is"
        actions={
          <>
            <Button variant="soft" icon="sparkles" href="/assistant">Ask about my money</Button>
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
          <p className="mt-3 max-w-xl text-sm leading-6 text-nav">{safe.text}</p>
          <ExplainButton subject="safe" itemKey="safe" className="mt-2" />
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {safe.parts.map((p) => (
              <div key={p.label} className="flex items-center justify-between gap-3 rounded-[14px] bg-white/70 px-3.5 py-2.5 text-[13px]">
                <span className="text-nav">{p.label}</span>
                <b className="num whitespace-nowrap">{p.sign} {p.text}</b>
              </div>
            ))}
          </div>
        </Card>

        {/* Things to Know */}
        <Card>
          <h2 className="text-lg font-semibold">Things to know</h2>
          {insight.thingsToKnow.length === 0 && <p className="mt-3 text-sm text-secondary">Nothing needs your attention today.</p>}
          <ul className="mt-3 space-y-2">
            {insight.thingsToKnow.map((t) => (
              <li key={t.key} className="rounded-inner bg-white p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold"><span className={cx("size-2 shrink-0 rounded-full", DOT[t.tone] ?? "bg-blue")} />{t.title}</p>
                <p className="mt-1 text-xs leading-5 text-nav">{t.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {t.link && <Link href={t.link} className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">{t.linkLabel}<Icon name="arrow-right" size={13} /></Link>}
                  <ExplainButton subject="thing" itemKey={t.key} />
                </div>
              </li>
            ))}
          </ul>

          {/* News & reads — NewsData.io articles, ordered by the user's own money topics */}
          {news.length > 0 && (
            <>
              <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-secondary">News &amp; reads</h3>
              <ul className="mt-2 space-y-2">
                {news.map((n) => (
                  <li key={n.id} className="rounded-inner bg-white p-3.5">
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold leading-5 hover:underline">{n.title}</a>
                    <p className="mt-1 text-xs text-secondary">{n.source} · {n.publishedLabel}</p>
                    {n.why && <p className="mt-1.5"><Chip tone="blue">{n.why}</Chip></p>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      {/* Suggestions */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Suggestions for you</h2>
          <span className="text-xs text-secondary">Ranked by impact and urgency · your 👍 / 👎 change the order</span>
        </div>
        <Suggestions items={insight.suggestions} />
      </Card>

      {/* Cash-flow analysis */}
      <Card className="mt-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Cash flow · {flow.label}</h2>
            <p className="text-xs text-secondary">Income by source and where it went, by bucket</p>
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

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <Stat label="Income" value={flow.totals.income.text} sub={flow.vsPrevious.incomePct === null ? "—" : `${flow.vsPrevious.incomePct > 0 ? "+" : ""}${flow.vsPrevious.incomePct}% ${flow.compareLabel}`} />
          <Stat label="Spent" value={flow.totals.spent.text} sub={flow.vsPrevious.spentPct === null ? "—" : `${flow.vsPrevious.spentPct > 0 ? "+" : ""}${flow.vsPrevious.spentPct}% ${flow.compareLabel}`} />
          <Stat label="Saved" value={flow.totals.saved.text} sub="Savings + goals" />
          {/* Left over after spending AND saving: the same "surplus" the Transactions page shows. */}
          <Stat label="Left over" value={flow.totals.leftOver.text} sub={`${flow.vsPrevious.leftOverText} ${flow.compareLabel}`} tone={flow.totals.leftOver.positive ? "text-green" : "text-red"} />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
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
      </Card>

      {/* Health indicators */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Financial health · {health.label}</h2>
          <span className="text-xs text-secondary">Green = on target · amber = close · red = needs work</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          <p className="mt-2 text-sm leading-6 text-nav">{forecast.text}</p>
          <div className="mt-4 space-y-2 text-[13px]">
            <Row label="In your wallets now" value={forecast.walletsText} />
            <Row label="Bills still due this month" value={`− ${forecast.billsDueText}`} />
            <Row label={`Day-to-day spending × ${forecast.daysLeft} days (${forecast.paceText}/day)`} value={`− ${forecast.spendAheadText}`} />
          </div>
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
            <p className="mt-1 text-xs text-secondary">{model.model.text}</p>
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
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
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-secondary">{model.model.source}. Estimates, not advice.</span>
              <ExplainButton subject="forecast" itemKey="forecast" />
            </div>
          </>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Patterns */}
        <Card>
          <h2 id="patterns" className="scroll-mt-24 text-lg font-semibold">Spending patterns</h2>
          <ul className="mt-3 space-y-2">
            {pattern.items.map((p) => (
              <li key={p.key} className="rounded-inner bg-white p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold"><span className={cx("size-2 rounded-full", DOT[p.tone])} />{p.title}</p>
                <p className="mt-1 text-xs leading-5 text-nav">{p.text}</p>
              </li>
            ))}
          </ul>
        </Card>

        {/* Income stability */}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Income stability</h2>
            {pattern.stability.cvPercent !== null && <Chip tone={STABILITY_TONE[pattern.stability.label]} dot>{pattern.stability.label}</Chip>}
          </div>
          <p className="mt-2 text-sm leading-6 text-nav">{pattern.stability.text}</p>
          <div className="mt-4 flex h-[120px] items-end justify-between gap-2">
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
        </Card>
      </div>

      {/* Counsellor action plan (Module 2 · Shifat) */}
      {plan && (
        <Card className="mt-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Action plan from {plan.counsellor}</h2><Chip tone="ink">{plan.done} of {plan.total} done</Chip></div>
          <Progress value={plan.percent} className="mt-3" barClass="bg-green" />
          <ul className="mt-3 space-y-1.5 text-sm">
            {plan.tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2">
                <span className={cx(t.done && "text-secondary line-through")}>{t.title}</span>
                <Chip tone={t.tone as Tone}>{t.due}</Chip>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="soft" icon="chevron-right" className="mt-3" href={`/sessions?id=${plan.bookingId}`}>Open the session</Button>
        </Card>
      )}
    </>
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
