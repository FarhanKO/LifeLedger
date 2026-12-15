// 04 · Personalized Budget & Festival Planner + Overspend Rebalancer + Festival Shield (Member 2 · Nafis).
// The server reads everything from the database; the interactive parts are client components that call the REST API.
import { BudgetView, NoBudget } from "@/components/budget/BudgetView";
import { MoneyFlowCard } from "@/components/budget/MoneyFlow";
import { FestivalShield } from "@/components/budget/FestivalShield";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { addMonths, fmtMonth, monthKey, monthRange, today } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as budgetService from "@/server/modules/budget/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await pageUser();
  const asked = (await searchParams).month;
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : monthKey(today());
  const start = monthRange(month).start;
  const [b, templates, festivals, festivalTemplates, wallets] = await Promise.all([
    budgetService.getBudget(user.id, month).catch(() => null),
    budgetService.listTemplates(),
    budgetService.listFestivals(user.id),
    budgetService.festivalTemplates(user.id),
    tracker.listWallets(user.id),
  ]);
  // The month as 3 steps (pay yourself first → must-pays → weekly envelopes), drawn under the headline numbers.
  const flow = b ? await budgetService.moneyFlow(user.id, month).catch(() => null) : null;
  // The rebalancer's preview is only needed when something is overspent.
  const preview = b && b.over > 0 ? await budgetService.rebalance(user.id, month, false).catch(() => null) : null;
  const nav = { prev: monthKey(addMonths(start, -1, 1)), next: monthKey(addMonths(start, 1, 1)) };
  const name = fmtMonth(start).split(" ")[0];

  return (
    <>
      <TopBar search="Search categories, festivals…" initials={initials(user.name)} />
      <PageHeader
        title={`${name} budget`}
        subtitle={b ? `Built for ${b.template} · from your assessment and the last three months of spending` : `${fmtMonth(start)} · no plan yet`}
        actions={
          <>
            <Button icon="chevron-left" href="/onboarding">Edit assessment</Button>
            <Button icon="chevron-left" href={`/budget?month=${nav.prev}`} aria-label="Previous month">{fmtMonth(addMonths(start, -1, 1)).slice(0, 3)}</Button>
            <Button href={`/budget?month=${nav.next}`} aria-label="Next month">{fmtMonth(addMonths(start, 1, 1)).slice(0, 3)} ›</Button>
          </>
        }
      />
      {b ? (
        <BudgetView budget={b} preview={preview} templates={templates.map((t) => t.lifeStage)} wallets={wallets.wallets}>
          {flow && <MoneyFlowCard flow={flow} />}
        </BudgetView>
      ) : (
        <NoBudget month={month} monthLabel={fmtMonth(start)} templates={templates.map((t) => t.lifeStage)} lifeStage={user.lifeStage?.split(" · ")[0] ?? ""} />
      )}
      <FestivalShield festivals={festivals} templates={festivalTemplates} wallets={wallets.wallets} />
    </>
  );
}
