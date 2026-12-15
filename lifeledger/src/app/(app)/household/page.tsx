// Member 4 · Shifat — Household Collaboration. Shared bills are split into each member's own tracker through a
// "Household tab" wallet, so personal budgets, cash flow and the household balances always agree.
import { BudgetCard, ExpenseButton, ExpensesCard, InviteButton, MembersCard, PrivacyCard, SharedGoalsCard, StartHousehold } from "@/components/household/HouseholdPanel";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { pageUser } from "@/server/engine/policy/auth";
import * as household from "@/server/modules/household/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function HouseholdPage() {
  const user = await pageUser();
  const [data, wallets, categories] = await Promise.all([household.overview(user.id), tracker.listWallets(user.id), tracker.listCategories()]);
  const h = data.household;
  const walletOptions = wallets.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, account: w.account, balanceText: w.balanceText }));
  const expenseCategories = categories.filter((c) => c.kind === "EXPENSE" && (c.bucket === "ESSENTIALS" || c.bucket === "DISCRETIONARY")).map((c) => c.name);

  return (
    <>
      <TopBar search="Search the household…" initials={initials(user.name)} />
      <PageHeader
        title={h ? h.name : "Household"}
        subtitle={h ? `You are ${h.me.roleLabel.toLowerCase()} · shared bills, budget and goals` : "Share bills and goals with family or flatmates"}
        actions={h && (
          <>
            {h.me.isOwner && <InviteButton />}
            {h.me.canEdit && <ExpenseButton h={h} wallets={walletOptions} categories={expenseCategories} />}
          </>
        )}
      />
      {!h ? (
        <StartHousehold invitations={data.invitations} />
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
          <div className="space-y-4">
            <MembersCard h={h} wallets={walletOptions} />
            <ExpensesCard h={h} />
          </div>
          <div className="space-y-4 lg:self-start">
            <BudgetCard h={h} categories={expenseCategories} />
            <SharedGoalsCard h={h} wallets={walletOptions} />
            <PrivacyCard h={h} />
          </div>
        </div>
      )}
    </>
  );
}
