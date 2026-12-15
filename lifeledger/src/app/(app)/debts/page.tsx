// Member 1 · Farhan — Debt Manager & Dhar-Dena (IOU) Ledger + Lending Trust Score.
// Server page: reads the debt service (which reconciles installments paid in the Payment Calendar) and the wallets.
// Cards show their headline; pointing at one or a click opens the rest (Detailed view opens them all).
import { AddDebtButton, DebtCards } from "@/components/debts/DebtCards";
import { IouLedger } from "@/components/debts/IouLedger";
import { PayoffPlanner } from "@/components/debts/PayoffPlanner";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Card, Chip, type Tone } from "@/components/ui/primitives";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";
import * as debt from "@/server/modules/debt/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function DebtsPage() {
  const user = await pageUser();
  const [list, plan, ledger, wallets, billList] = await Promise.all([
    debt.list(user.id), debt.strategies(user.id, 2000), debt.ledger(user.id), tracker.listWallets(user.id), bills.listBills(user.id),
  ]);
  const open = list.debts.filter((d) => !d.closed);
  const linked = new Set(list.debts.map((d) => d.billId));
  // Bills that could be a loan installment and are not linked to a debt yet.
  const linkable = billList.filter((b) => b.active && !linked.has(b.id) && b.category.bucket === "DEBT").map((b) => ({ id: b.id, name: b.name, amountText: b.amountText }));
  const walletOptions = wallets.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, account: w.account, balanceText: w.balanceText }));
  const t = list.totals;

  return (
    <>
      <TopBar search="Search loans, people…" initials={initials(user.name)} />
      <PageHeader
        title="Debts & Dhar-Dena"
        subtitle="Pay loans off sooner, and keep money between friends and family clear"
        actions={<AddDebtButton wallets={walletOptions} bills={linkable} />}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <Card hero className="!p-7">
          <p className="caption !text-secondary">Formal debt</p>
          <p className="num mt-2 text-[40px] font-bold leading-none">{t.owedText}</p>
          <p className="mt-2 text-sm text-nav">{open.length} open loan{open.length === 1 ? "" : "s"} · {t.installmentsText} in installments a month</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[14px] bg-white/70 p-3.5">
              <p className="text-xs text-secondary">Debt-free with the best plan + {plan.extraText} a month</p>
              <p className="mt-1 text-lg font-semibold">{plan.strategies.find((s) => s.key === plan.recommended)?.debtFreeLabel ?? "No debts"}</p>
            </div>
            <div className="rounded-[14px] bg-white/70 p-3.5">
              <p className="text-xs text-secondary">Others owe you (Dhar-Dena)</p>
              <p className="num mt-1 text-lg font-semibold">{ledger.totals.owedToMeText}</p>
            </div>
          </div>
        </Card>
        {/* The DTI number; pointing at it or a click opens the installments-vs-income line and the 0–50% scale. */}
        <ExpandCard hover>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Debt-to-income</h2>
            <Chip tone={t.dtiBand.tone as Tone} dot>{t.dtiBand.label}</Chip>
          </div>
          <p className="num mt-3 text-[32px] font-bold leading-none">{t.dti}%</p>
          <ExpandLink label="What does this mean?" hideLabel="Hide" className="mt-3" />
          <WhenOpen>
          <p className="mt-2 text-sm text-nav">{t.installmentsText} of installments against a safe income of {t.incomeText} a month.</p>
          <div className="relative mt-4 h-2 rounded-full bg-gradient-to-r from-green via-amber to-red">
            <span className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-[3px] border-ink bg-white" style={{ left: `${Math.min(100, t.dti * 2)}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-secondary"><span>0%</span><span>20%</span><span>40%</span><span>50%+</span></div>
          <p className="mt-4 flex items-start gap-1.5 text-xs text-secondary"><Icon name="info" size={13} className="mt-0.5 shrink-0" />{t.note}</p>
          </WhenOpen>
        </ExpandCard>
      </div>

      <Card className="mt-4">
        <h2 className="mb-4 text-lg font-semibold">Your loans &amp; cards</h2>
        <DebtCards debts={list.debts} wallets={walletOptions} />
      </Card>

      {open.length > 0 && (
        <ExpandCard hover className="mt-4">
          <h2 className="text-lg font-semibold">Fastest way out</h2>
          <p className="mt-1 text-sm text-nav">
            With {plan.extraText} extra a month you are debt-free by <b className="text-primary">{plan.strategies.find((s) => s.key === plan.recommended)?.debtFreeLabel ?? "—"}</b>.
          </p>
          <ExpandLink label="Compare Avalanche, Snowball and your own order" hideLabel="Hide the comparison" className="mt-3" />
          <WhenOpen className="pt-3">
            <PayoffPlanner initial={plan} debts={[...open].sort((a, b) => a.customOrder - b.customOrder).map((d) => ({ id: d.id, name: d.name }))} />
          </WhenOpen>
        </ExpandCard>
      )}

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">Dhar-Dena ledger</h2>
        <p className="text-xs text-secondary">Money between you and friends, family and the corner shop</p>
        <IouLedger ledger={ledger} wallets={walletOptions} today={ymd(today())} />
      </Card>
    </>
  );
}
