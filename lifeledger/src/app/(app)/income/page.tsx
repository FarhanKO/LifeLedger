// Income (Member 1 · Farhan, cash-flow analysis) + Remittance (Member 4 · Shifat, ExchangeRate API) on one page.
// Top: an analysis of everything the user earned — the usual month, patterns and tips, and a comparison with
// people in the same position (chart behind "Load more"). Income is recorded in Transactions, not here.
// Bottom, only for people who get money from abroad: one box per currency.
// Cards show their headline; a click anywhere on one (or Detailed view) opens the rest.
// A remittance is saved as an Income transaction, so it is already inside the totals at the top;
// the bottom part shows what that money cost on the way (exchange-rate spread, fees, the 2.5% incentive).
import Link from "next/link";
import { CurrencySlides } from "@/components/income/CurrencySlides";
import { RecentIncome } from "@/components/income/RecentIncome";
import { MoneyLineChart } from "@/components/charts/Charts";
import { AddRemittanceButton, CashOutCalculator, DeleteRemittance } from "@/components/household/RemittanceActions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, Empty, Progress } from "@/components/ui/primitives";
import { ExpandCard, ExpandChevron, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { ShowMore } from "@/components/ui/Reveal";
import { formatBDT, formatTaka } from "@/server/core/money";
import { today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as cashflow from "@/server/modules/cashflow/service";
import * as household from "@/server/modules/household/service";
import * as ml from "@/server/modules/ml/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";

const yieldTone = (pct: number) => (pct >= 99 ? "green" : pct >= 97 ? "amber" : "red");
const DOT = { green: "bg-green", amber: "bg-amber", red: "bg-red", blue: "bg-blue" } as const;

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[14px] bg-white px-3.5 py-2.5">
      <dt className="text-xs text-secondary">{label}</dt>
      <dd className={`num mt-0.5 truncate font-semibold ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span className={`h-1 w-4 rounded-full ${className}`} />{label}</span>;
}

export default async function IncomePage() {
  const user = await pageUser();
  const [remit, month, analysis, plan, incomes, wallets] = await Promise.all([
    household.getsRemittance(user.id),
    cashflow.analysis(user.id),
    cashflow.incomeAnalysis(user.id),
    onboarding.planningInputs(user.id),
    tracker.listTransactions(user.id, { type: "INCOME", limit: 2 }), // the rest load with "Load more"
    tracker.listWallets(user.id),
  ]);
  const peers = await ml.incomePeers(user.id, analysis.months, analysis.average);
  const tips = peers && analysis.completeMonths > 0 ? [...analysis.tips, peers.tip] : analysis.tips;
  const income = month.totals.income;
  const bars = analysis.months.slice(-6);
  const maxMonth = Math.max(1, ...bars.map((t) => t.income));

  return (
    <>
      <TopBar search="Search transactions, payees, notes…" initials={initials(user.name)} />
      <PageHeader
        title={remit ? "Income & Remittance" : "Income"}
        subtitle={remit ? "How your income moves, what to do about it, and what the money from abroad really brought in" : "How your income moves, and what to do about it"}
        // Income is recorded in Transactions (the hub); this page only reads and analyses it.
        actions={<Button href="/transactions" icon="plus">Record income in Transactions</Button>}
      />

      {/* ── Income ── */}
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <ExpandCard hero hover className="!p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="caption flex items-center gap-1 !text-secondary">Income · {month.label}{plan && <ExpandChevron label="your safe baseline" className="!size-5" />}</p>
              <p className="num mt-2 text-[40px] font-bold leading-none">{income.text}</p>
              <p className="mt-2 text-sm text-nav">
                {month.vsPrevious.incomePct === null ? "First month with income" : `${month.vsPrevious.incomePct > 0 ? "+" : ""}${month.vsPrevious.incomePct}% ${month.compareLabel}`}
              </p>
            </div>
            {/* Up to six months of income as small bars, this month last. */}
            <div className="flex h-20 items-end gap-1.5" aria-label="Income by month">
              {bars.map((t) => (
                <span key={t.month} className="flex flex-col items-center gap-1" title={`${t.label}: ${formatTaka(t.income)}`}>
                  <span className="w-5 rounded-md bg-ink" style={{ height: `${Math.max(4, (t.income / maxMonth) * 56)}px` }} />
                  <span className="text-[10px] text-secondary">{t.label}</span>
                </span>
              ))}
            </div>
          </div>
          {plan && (
            <WhenOpen>
              <p className="mt-4 rounded-[14px] bg-white/70 p-3.5 text-sm">
                Your plan uses a safe baseline of <b>{formatBDT(plan.safeBaseline)}</b>
                {plan.irregular ? " — your lowest month of the last 6, because your income changes month to month." : " — a typical month of your income."}
              </p>
            </WhenOpen>
          )}
        </ExpandCard>

        {/* The usual month, from complete months only (this month is not over yet). */}
        <Card>
          <h2 className="text-lg font-semibold">Your usual month</h2>
          <p className="text-xs text-secondary">{analysis.completeMonths ? `From your last ${analysis.completeMonths} complete month${analysis.completeMonths === 1 ? "" : "s"}` : "Appears after your first full month"}</p>
          {analysis.completeMonths > 0 ? (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
              <Stat label="Average" value={analysis.averageText} />
              <Stat label="Steadiness" value={analysis.stability.cvPercent === null ? "—" : `${analysis.stability.label} · ±${analysis.stability.cvPercent}%`} />
              <Stat label="Lowest month" value={analysis.lowestText} />
              <Stat label="Highest month" value={analysis.highestText} />
              <Stat label="Trend" value={analysis.trendPct === null ? "Needs 4 months" : `${analysis.trendPct > 0 ? "+" : ""}${analysis.trendPct}%`} tone={analysis.trendPct === null ? undefined : analysis.trendPct >= 0 ? "text-green" : "text-red"} />
              <Stat label="Main source" value={analysis.top ? `${analysis.top.share}% ${analysis.top.source}` : "—"} />
            </dl>
          ) : (
            <div className="mt-3"><Empty icon="banknote" text="Record your income in Transactions; the patterns show after a full month." /></div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2"><Icon name="lightbulb" size={18} /><h2 className="text-lg font-semibold">What we noticed</h2></div>
          <p className="text-xs text-secondary">Patterns in your income · tap one for what to do</p>
          {tips.length === 0 ? (
            <p className="mt-3 text-sm text-secondary">Tips appear after your first full month of income.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {tips.map((t) => (
                // The headline only; a click on it (or Detailed view) adds the numbers and what to do.
                <ExpandCard key={t.key} as="li" bare hover className="flex gap-3 rounded-inner bg-white px-4 py-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[t.tone]}`} />
                  <span className="min-w-0 flex-1 text-[13px]"><b className="block font-semibold">{t.title}</b><WhenOpen><span className="block pt-0.5 text-nav">{t.text}</span></WhenOpen></span>
                  <ExpandChevron label={t.title} className="-my-1 -mr-2" />
                </ExpandCard>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Where it came from</h2>
          <p className="text-xs text-secondary">{month.label} · by income category{remit ? " (remittances included)" : ""}</p>
          {month.flow.sources.length === 0 ? (
            <div className="mt-3"><Empty icon="banknote" text="No income recorded this month yet." /></div>
          ) : (
            <ul className="mt-3 space-y-3">
              {month.flow.sources.map((s) => (
                <li key={s.name}>
                  <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-medium">{s.name}</span><span><b className="num">{s.text}</b> <span className="text-xs text-secondary">{s.percent}%</span></span></div>
                  <Progress value={s.percent} className="mt-1.5 h-2 !bg-white" barClass="bg-green" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* People in your position: the title only; "Load more" (or a click anywhere on it) opens the points and the chart. */}
      {peers && analysis.completeMonths > 0 && (
        <ExpandCard hover className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">You and people in your position</h2>
            <ExpandLink label="Load more" hideLabel="Show less" />
          </div>
          <WhenOpen>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-nav marker:text-muted">
              <li>A typical month for {peers.who} is <b>{peers.typicalText}</b>.</li>
              <li>Your average is <b>{analysis.averageText}</b> — more than {peers.percentile}% of them.</li>
            </ul>
            <div className="mt-3 rounded-inner bg-white p-4">
              <MoneyLineChart
                data={peers.chart}
                series={[{ key: "you", label: "You", color: "ink" }, { key: "peers", label: "People like you", color: "grey", dashed: true }]}
                guides={[{ y: analysis.average, color: "blue" }, ...(analysis.safeBaseline ? [{ y: analysis.safeBaseline, color: "amber" }] : [])]}
              />
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-nav">
                <Legend className="bg-ink" label="Your income" />
                <Legend className="bg-muted" label="People in your position (median)" />
                <Legend className="bg-blue" label={`Your average ${analysis.averageText}`} />
                {analysis.safeBaseline !== null && <Legend className="bg-amber" label={`Safe baseline ${formatTaka(analysis.safeBaseline)}`} />}
              </div>
              <p className="mt-3 text-xs text-secondary">{peers.count} most similar households by size, dependants, area and type of work (income not used to pick them). {month.label.split(" ")[0]} is so far. {peers.source}.</p>
            </div>
          </WhenOpen>
        </ExpandCard>
      )}

      <Card className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Recent income</h2>
          <Link href="/transactions" className="flex items-center gap-1 text-[13px] font-semibold text-blue">All transactions<Icon name="chevron-right" size={15} /></Link>
        </div>
        {incomes.transactions.length === 0 ? (
          <div className="mt-3"><Empty icon="banknote" text="Your salary, freelance payouts and other income will show here." /></div>
        ) : (
          <RecentIncome initial={incomes.transactions} total={incomes.total} />
        )}
      </Card>

      {/* ── Remittance: only for people who get money from abroad ── */}
      {remit && <RemittanceSection userId={user.id} wallets={wallets.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, account: w.account, balanceText: w.balanceText }))} />}
    </>
  );
}

async function RemittanceSection({ userId, wallets }: { userId: string; wallets: { id: string; name: string; balanceText: string }[] }) {
  const [data, fx, linkable] = await Promise.all([household.remittances(userId), household.rates(), household.linkableIncomes(userId)]);
  return (
    <section id="remittance" className="mt-10 scroll-mt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Remittance</h2>
          <p className="mt-1 text-sm text-secondary">Money from abroad, one box per currency. Each transfer is already counted in your income above.</p>
        </div>
        <AddRemittanceButton wallets={wallets} linkable={linkable} today={ymd(today())} />
      </div>

      {data.currencies.length === 0 ? (
        <Card className="mt-4"><Empty icon="globe" text="Add money received from abroad — freelance payouts, family abroad — to see the rate you really got." /></Card>
      ) : (
        <div className="mt-4">
          <CurrencySlides currencies={data.currencies.map((c) => c.currency)}>
            {data.currencies.map((c) => (
              // The total and two lines; a click or pointing at it opens the latest 3 transfers, then "Load more".
              <ExpandCard key={c.currency} hero hover className="h-full !p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5"><span className="grid size-10 place-items-center rounded-full bg-white text-[13px] font-bold">{c.currency}</span><span className="text-sm text-nav">{c.foreignText} · {c.count} transfer{c.count === 1 ? "" : "s"}</span></span>
                  <span className="flex items-center gap-1"><Chip tone={yieldTone(c.avgYield)} dot>{c.avgYield}% reached you</Chip><ExpandChevron label="latest transfers" /></span>
                </div>
                <p className="num mt-4 text-[32px] font-bold leading-none">{c.netText}</p>
                <p className="mt-2 text-sm text-nav">You got <b>৳{c.yourRate.toFixed(2)}</b> per {c.currency} · market ৳{c.marketRate.toFixed(2)}</p>
                <p className="mt-1 text-xs text-secondary"><span className="text-red">{c.lostText}</span> lost to rate spread and fees{c.bestChannel ? <> · best channel <b className="text-primary">{c.bestChannel}</b></> : null}</p>
                <WhenOpen>
                  <ShowMore
                    className="mt-4 space-y-2"
                    initial={3}
                    moreLabel={`Load more (${c.latest.length - 3})`}
                    items={c.latest.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 rounded-inner bg-white px-4 py-2.5 text-[13px]">
                        <span className="min-w-0 flex-1"><b className="font-semibold">{r.foreignText}</b> via {r.channelName}<span className="block text-xs text-secondary">{r.dateLabel}</span></span>
                        <b className="num">{r.netText}</b>
                        <Chip tone={yieldTone(r.yieldPct)}>{r.yieldPct}%</Chip>
                      </div>
                    ))}
                  />
                </WhenOpen>
              </ExpandCard>
            ))}
          </CurrencySlides>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Today&apos;s market rates</h3>
            <Chip tone={fx.source === "exchangerate-api" ? "green" : "neutral"} dot>{fx.source === "exchangerate-api" ? "ExchangeRate API" : "Offline rates"}</Chip>
          </div>
          <ShowMore
            className="mt-3 grid grid-cols-2 gap-2"
            initial={4}
            noun="more currencies"
            items={fx.rates.map((r) => (
              <div key={r.currency} className="rounded-[14px] bg-white px-3.5 py-2.5"><p className="text-xs text-secondary">1 {r.currency}</p><p className="num font-semibold">{r.text}</p></div>
            ))}
          />
          <p className="mt-3 text-xs text-secondary">Cached once a day · {fx.day}</p>
        </Card>
        <Card>
          <h3 className="text-lg font-semibold">Channels ranked by what reached you</h3>
          {data.ranking.length === 0 ? (
            <p className="mt-2 text-sm text-secondary">Rankings appear after your first transfer.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {data.ranking.map((r) => (
                <div key={r.channelName} className="flex items-center gap-3 rounded-inner bg-white px-4 py-3 text-[13px]">
                  <b className="flex-1">{r.channelName}</b>
                  {r.best && <Chip tone="green">Best</Chip>}
                  <span className="text-right"><b className="num">{r.avgYield}%</b><span className="block text-xs text-secondary">{r.count} transfer{r.count === 1 ? "" : "s"}</span></span>
                </div>
              ))}
            </div>
          )}
          {data.advice && <p className="mt-3 text-xs text-nav">{data.advice}</p>}
        </Card>
      </div>

      {data.remittances.length > 0 && (
        <ExpandCard hover className="mt-4">
          <h3 className="text-lg font-semibold">Every transfer</h3>
          <ExpandLink label={`See all ${data.remittances.length} transfers with rates and fees`} hideLabel="Hide the table" className="mt-2" />
          <WhenOpen>
            <div className="mt-3 overflow-x-auto rounded-inner bg-white">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead className="text-xs text-secondary">
                  <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Sent</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3 text-right">Market vs you</th><th className="px-4 py-3 text-right">Fees</th><th className="px-4 py-3 text-right">Incentive</th><th className="px-4 py-3 text-right">Net</th><th className="px-4 py-3 text-right">Yield</th><th /></tr>
                </thead>
                <tbody>
                  {data.remittances.map((r) => (
                    <tr key={r.id} className="border-t border-line">
                      <td className="px-4 py-3">{r.dateLabel}</td>
                      <td className="px-4 py-3 font-medium">{r.foreignText}</td>
                      <td className="px-4 py-3">{r.channelName}{r.linked && <Chip className="ml-1.5 !bg-card">linked</Chip>}<span className="block text-xs text-secondary">into {r.wallet}</span></td>
                      <td className="px-4 py-3 text-right">৳{r.marketRate.toFixed(2)} vs ৳{r.creditedRate.toFixed(2)}<span className="block text-xs text-red">spread {r.spreadText}</span></td>
                      <td className="num px-4 py-3 text-right">{r.feesText}</td>
                      <td className="num px-4 py-3 text-right text-green">{r.incentiveText}</td>
                      <td className="num px-4 py-3 text-right font-semibold">{r.netText}</td>
                      <td className="px-4 py-3 text-right"><Chip tone={yieldTone(r.yieldPct)}>{r.yieldPct}%</Chip></td>
                      <td className="px-2 py-3"><DeleteRemittance id={r.id} linked={r.linked} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </WhenOpen>
          <p className="mt-3 text-xs text-secondary">Yield = what reached you (with the 2.5% incentive) ÷ the market value of the foreign amount that day.</p>
        </ExpandCard>
      )}

      <ExpandCard hover className="mt-4">
        <h3 className="text-lg font-semibold">Cheapest way to cash out</h3>
        <p className="text-xs text-secondary">bKash, Nagad and Rocket fees compared — agent, ATM or bank transfer</p>
        <ExpandLink label="Open the calculator" hideLabel="Close the calculator" className="mt-3" />
        <WhenOpen className="pt-3"><CashOutCalculator /></WhenOpen>
      </ExpandCard>
    </section>
  );
}
