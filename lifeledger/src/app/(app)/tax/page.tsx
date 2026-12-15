// Member 3 · Taufiqur — Tax Rebate & Investment Planner + Grow Your Money + Where to Invest.
// The tax year's slabs, thresholds and rebate rules come from the database (admin-maintained), never from code.
// Headline first: each card leads with one number; slabs, lists and the calculator open on "Show details".
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { DeleteInvestment, GrowCalculator, InvestmentButton, ProfileButton, RiskQuizButton } from "@/components/tax/TaxActions";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, Empty, Notice, Progress, cx } from "@/components/ui/primitives";
import { ExpandCard, ExpandChevron, WhenOpen } from "@/components/ui/ExpandCard";
import { Reveal, ShowMore } from "@/components/ui/Reveal";
import { pageUser } from "@/server/engine/policy/auth";
import * as goals from "@/server/modules/goals/service";
import * as tax from "@/server/modules/tax/service";
import * as tracker from "@/server/modules/tracker/service";

const RISK_TONE: Record<string, "green" | "amber" | "red"> = { LOW: "green", MEDIUM: "amber", HIGH: "red" };

export default async function TaxPage() {
  const user = await pageUser();
  const p = await tax.planner(user.id).catch(() => null);
  const header = (actions?: React.ReactNode) => (
    <>
      <TopBar search="Search tax, investments…" initials={initials(user.name)} />
      <PageHeader title="Tax & investments" subtitle="Your rebate, how to grow your savings and where to invest" actions={actions} />
    </>
  );
  if (!p) {
    return (
      <>
        {header()}
        <Card className="mt-6"><Empty icon="calculator" text="This year's tax rules aren't set up yet. An admin adds them under Reference data." /></Card>
      </>
    );
  }
  const [growData, where, goalOptions, wallets] = await Promise.all([tax.grow(user.id), tax.whereToInvest(), goals.options(user.id), tracker.listWallets(user.id)]);
  const walletOptions = wallets.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, account: w.account, balanceText: w.balanceText }));
  // One-line summary for "Grow your money": the best option vs leaving the money idle, in today's money.
  const growRows = growData.calculator.rows;
  const bestGrow = growRows.reduce((a, b) => (b.real > a.real ? b : a), growRows[0]);
  const idleGrow = growRows.find((r) => r.key === "IDLE");

  return (
    <>
      {header(
        <>
          <Button icon="printer" href="/tax/report">Print summary</Button>
          <ProfileButton p={p} />
          <InvestmentButton p={p} goals={goalOptions} wallets={walletOptions} />
        </>,
      )}
      {p.staleYear && <Notice className="mt-4">{p.staleYear}</Notice>}
      {p.estimated && <Notice tone="blue" className="mt-4">Income is projected from your Transactions for FY {p.fiscalYear}, and your taxpayer type and area come from your assessment. Open “My income details” to add tax already paid and make it exact.</Notice>}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <Card hero className="!p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption !text-secondary">{p.paid > 0 ? "Tax still to pay" : "Estimated tax payable"} · FY {p.fiscalYear}</p>
            <Chip tone="ink">{p.profile.categoryLabel}</Chip>
          </div>
          <p className="num mt-2 text-[40px] font-bold leading-none">{p.dueText}</p>
          {p.paid > 0 && <p className="mt-2 text-sm text-nav">Tax for the year {p.payableText} − already paid {p.paidText}{p.refund > 0 && <> · <b className="text-green">{p.refundText} to claim back</b></>}</p>}
          <div className="mt-6 flex justify-between text-[15px] font-semibold"><span>Rebate earned {p.rebateText}</span><span>of {p.bestRebateText} possible</span></div>
          <Progress value={p.rebatePercent} className="mt-2 h-3" barClass="bg-green" />
          <Reveal label="How the rebate works" hideLabel="Hide" className="mt-4">
            <p className="text-sm text-nav">Tax {p.grossText} − rebate {p.rebateText} (minimum tax {p.minimumText})</p>
            <p className="mt-2 text-xs leading-5 text-nav">{p.rule} Eligible invested so far: {p.investedText}; the full rebate needs {p.investForBestText}.</p>
          </Reveal>
        </Card>

        <ExpandCard hover>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Deadline</h2>
            <Chip tone={p.deadline.daysLeft < 60 ? "red" : "amber"} dot>{p.deadline.daysLeft} days left</Chip>
          </div>
          <p className="mt-2 flex items-center justify-between gap-2 text-sm text-secondary">{p.deadline.label}<ExpandChevron label="what to do before it" /></p>
          <WhenOpen><p className="mt-3 text-sm leading-6">{p.deadline.text}</p></WhenOpen>
          {p.whatToInvest.plan.length > 0 && (
            <>
              <p className="caption mt-4">Suggested for a {p.whatToInvest.profile.toLowerCase()} profile</p>
              <ShowMore
                className="mt-2 space-y-2"
                initial={2}
                noun="more options"
                items={p.whatToInvest.plan.map((w) => (
                  <div key={w.key} className="flex items-center justify-between gap-2 rounded-[12px] bg-white px-3 py-2 text-[13px]">
                    <span>{w.name}</span>
                    <span className="flex items-center gap-2"><b className="num">{w.amountText}</b><InvestmentButton p={p} goals={goalOptions} wallets={walletOptions} preset={{ optionKey: w.key, amount: w.amount }} /></span>
                  </div>
                ))}
              />
              {p.whatToInvest.uncoveredText && <p className="mt-2 text-xs text-amber">{p.whatToInvest.uncoveredText} has no room left in the eligible options this year.</p>}
            </>
          )}
        </ExpandCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <h2 className="text-lg font-semibold">How your tax is worked out</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-inner bg-white p-4"><p className="text-xs text-secondary">Taxable income</p><p className="num mt-1 text-xl font-bold">{p.income.taxableText}</p></div>
            <div className="rounded-inner bg-white p-4"><p className="text-xs text-secondary">Tax before rebate</p><p className="num mt-1 text-xl font-bold">{p.grossText}</p></div>
          </div>
          <Reveal label="See the slabs" hideLabel="Hide the slabs" className="mt-3">
          <div className="space-y-1.5 text-[13px]">
            <Line label="Salary + festival bonus" value={p.income.salaryText} />
            <Line label="Salary exemption (⅓ of salary, capped)" value={`− ${p.income.exemptionText}`} />
            {p.income.hasFreelance && <Line label="Freelance income" value={p.income.freelanceText} />}
            {p.income.freelanceExempt > 0 && <Line label="Freelance exemption (IT-enabled services)" value={`− ${p.income.freelanceExemptText}`} />}
            {(p.income.hasBusiness || !p.income.hasFreelance) && <Line label="Business income" value={p.income.businessText} />}
            {p.income.hasOther && <Line label="Interest, rent & other income" value={p.income.otherText} />}
            <Line label="Taxable income" value={p.income.taxableText} bold />
            <Line label={`Tax-free for a ${p.profile.categoryLabel.toLowerCase()}`} value={p.income.taxFreeText} />
          </div>
          <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[300px] text-left text-[13px]">
            <thead className="text-xs text-secondary"><tr><th className="py-1.5">Slab</th><th className="py-1.5 text-right">Amount</th><th className="py-1.5 text-right">Rate</th><th className="py-1.5 text-right">Tax</th></tr></thead>
            <tbody>
              {p.slabs.map((s) => (
                <tr key={s.label} className="border-t border-line"><td className="py-1.5">{s.label}</td><td className="num py-1.5 text-right">{s.portionText}</td><td className="py-1.5 text-right">{s.ratePct}%</td><td className="num py-1.5 text-right">{s.taxText}</td></tr>
              ))}
              <tr className="border-t border-line font-semibold"><td className="py-1.5" colSpan={3}>Gross tax</td><td className="num py-1.5 text-right">{p.grossText}</td></tr>
            </tbody>
          </table>
          </div>
          </Reveal>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Invested this year</h2>
            <b className="num text-xl">{p.investedText}</b>
          </div>
          {p.investments.length === 0 && <p className="mt-3 text-sm text-secondary">Nothing marked yet. Mark DPS installments, Sanchayapatra or bonds as you buy them.</p>}
          <ShowMore
            className="mt-3 space-y-1.5"
            initial={3}
            noun="more"
            items={p.investments.map((i) => (
              <div key={i.id} className="flex items-center gap-2 rounded-[12px] bg-white px-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{i.option}{i.note && <span className="text-secondary"> · {i.note}</span>}</span>
                <span className="text-xs text-secondary">{i.label}</span>
                <b className="num">{i.amountText}</b>
                <DeleteInvestment id={i.id} />
              </div>
            ))}
          />
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Grow your money</h2>
            <p className="text-xs text-secondary">{growData.profileText}</p>
          </div>
          <RiskQuizButton quiz={p.quiz} current={p.profile.riskProfile} />
        </div>
        {bestGrow && idleGrow && (
          <p className="mt-3 text-sm leading-6 text-nav">
            {growRows[0]?.paidInText} paid in over {growData.calculator.years} years becomes <b className="num text-green">{bestGrow.realText}</b> in {bestGrow.name.toLowerCase()}, but only <b className="num text-red">{idleGrow.realText}</b> if it sits idle (in today&apos;s money).
          </p>
        )}
        <Reveal label="Open the growth calculator" hideLabel="Close the calculator" className="mt-3">
          <GrowCalculator initial={growData} />
        </Reveal>
      </Card>

      <Card className="mt-4">
        <h2 id="where" className="scroll-mt-24 text-lg font-semibold">Where to invest</h2>
        <p className="text-xs text-secondary">Where to buy each option, what it pays, the minimum and the papers you need</p>
        <ShowMore
          className="mt-4 space-y-2"
          initial={3}
          noun="more options"
          items={where.map((o) => (
            // Headline row only; pointing at it (or a click) opens where to buy it, the rates and the papers.
            <ExpandCard key={o.key} as="div" bare hover className="rounded-inner bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-semibold">{o.name}</span>
                {o.rebateEligible && <Chip tone="green">Rebate-eligible</Chip>}
                <Chip tone={RISK_TONE[o.risk] ?? "neutral"} dot>{o.risk.toLowerCase()} risk</Chip>
                <span className="text-xs text-secondary">{o.returnText} · {o.lockIn}</span>
                <ExpandChevron label={`${o.name} providers`} />
              </div>
              <WhenOpen>
              {o.capText && <p className="mt-2 text-xs text-secondary">{o.capText}</p>}
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {o.providers.map((pr) => (
                  <div key={pr.id} className="rounded-[14px] bg-card p-3 text-[13px]">
                    <p className="flex items-center justify-between gap-2 font-semibold">{pr.name}<span className="text-xs font-normal text-secondary">{pr.channel}</span></p>
                    <p className="mt-1">{pr.rateText} · from {pr.minAmountText} · {pr.lockIn}</p>
                    <p className="mt-1 text-xs text-secondary">Bring: {pr.documents.join(", ")}</p>
                    {pr.link && <a href={pr.link} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">Official site<Icon name="external-link" size={12} /></a>}
                  </div>
                ))}
              </div>
              </WhenOpen>
            </ExpandCard>
          ))}
        />
        <p className="mt-3 text-xs text-secondary">General information, not a recommendation of any provider. Confirm current rates with the provider.</p>
      </Card>
    </>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={cx("flex justify-between gap-3", bold && "font-semibold")}>
      <span className={bold ? "" : "text-nav"}>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}
