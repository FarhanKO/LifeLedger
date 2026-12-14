// Member 4 · Shifat — Remittance Yield Tracker (ExchangeRate API) and the MFS cash-out optimizer.
// Every remittance stores the market rate of its day, so the hidden cost (spread + fees) can be shown.
// Simple view: totals, rates and the channel ranking; the full transfer table and the calculator open on demand.
import { AddRemittanceButton, CashOutCalculator, DeleteRemittance } from "@/components/household/RemittanceActions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Card, Chip, Empty } from "@/components/ui/primitives";
import { Reveal, ShowMore } from "@/components/ui/Reveal";
import { today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function RemittancesPage() {
  const user = await pageUser();
  const [data, fx, linkable, wallets] = await Promise.all([household.remittances(user.id), household.rates(), household.linkableIncomes(user.id), tracker.listWallets(user.id)]);
  const walletOptions = wallets.wallets.map((w) => ({ id: w.id, name: w.name, balanceText: w.balanceText }));

  return (
    <>
      <TopBar search="Search remittances…" initials={initials(user.name)} />
      <PageHeader
        title="Remittances"
        subtitle="Is money from abroad reaching you at a fair rate?"
        actions={<AddRemittanceButton wallets={walletOptions} linkable={linkable} today={ymd(today())} />}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <Card hero className="!p-7">
          <p className="caption !text-secondary">Received from abroad</p>
          <p className="num mt-2 text-[40px] font-bold leading-none">{data.totals.netText}</p>
          <p className="mt-2 text-sm text-nav">{data.totals.count} transfer{data.totals.count === 1 ? "" : "s"} · <b className="text-red">{data.totals.lostText}</b> lost to exchange-rate spread and fees</p>
          {data.advice && <p className="mt-4 rounded-[14px] bg-white/70 p-3.5 text-sm">{data.advice}</p>}
        </Card>
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Today&apos;s market rates</h2>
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
      </div>

      {data.ranking.length > 0 && (
        <Card className="mt-4">
          <h2 className="text-lg font-semibold">Channels ranked by what reached you</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.ranking.map((r) => (
              <div key={r.channelName} className="rounded-inner bg-white p-4">
                <div className="flex items-center justify-between gap-2"><b>{r.channelName}</b>{r.best && <Chip tone="green">Best</Chip>}</div>
                <p className="num mt-2 text-xl font-bold">{r.avgYield}%</p>
                <p className="text-xs text-secondary">of the market value on average · {r.count} transfer{r.count === 1 ? "" : "s"} · {r.netText}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">Every transfer</h2>
        {data.remittances.length === 0 ? (
          <div className="mt-3"><Empty icon="send" text="Add money received from abroad — freelance payouts, family abroad — to see the rate you really got." /></div>
        ) : (
          <>
          {/* Simple view: the latest three as one line each; the full table (rates, fees, incentive) is one click away. */}
          <ul className="mt-3 space-y-2">
            {data.remittances.slice(0, 3).map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-inner bg-white px-4 py-3 text-[13px]">
                <span className="min-w-0 flex-1"><b className="font-semibold">{r.foreignText}</b> via {r.channelName}<span className="block text-xs text-secondary">{r.dateLabel}</span></span>
                <b className="num">{r.netText}</b>
                <Chip tone={r.yieldPct >= 99 ? "green" : r.yieldPct >= 97 ? "amber" : "red"}>{r.yieldPct}%</Chip>
              </li>
            ))}
          </ul>
          <Reveal label={`See all ${data.remittances.length} transfers with rates and fees`} hideLabel="Hide the table" className="mt-3">
          <div className="overflow-x-auto rounded-inner bg-white">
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
                    <td className="px-4 py-3 text-right"><Chip tone={r.yieldPct >= 99 ? "green" : r.yieldPct >= 97 ? "amber" : "red"}>{r.yieldPct}%</Chip></td>
                    <td className="px-2 py-3"><DeleteRemittance id={r.id} linked={r.linked} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </Reveal>
          </>
        )}
        <p className="mt-3 text-xs text-secondary">Yield = what reached you (with the 2.5% incentive) ÷ the market value of the foreign amount that day.</p>
      </Card>

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">Cheapest way to cash out</h2>
        <p className="text-xs text-secondary">bKash, Nagad and Rocket fees compared — agent, ATM or bank transfer</p>
        <Reveal label="Open the calculator" hideLabel="Close the calculator" className="mt-3">
          <CashOutCalculator />
        </Reveal>
      </Card>
    </>
  );
}
