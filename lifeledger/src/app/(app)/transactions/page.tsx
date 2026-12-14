// 01 · Smart Income & Expense Tracker (Member 1 · MD Farhan). Server part: loads everything from the DB.
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { TransactionsView } from "@/components/tracker/TransactionsView";
import { addDays, monthKey, monthRange, today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as tracker from "@/server/modules/tracker/service";

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await pageUser();
  const { q = "" } = await searchParams; // from the top-bar search
  const month = monthKey(today());
  const { start, end } = monthRange(month);
  const range = { from: ymd(start), to: ymd(addDays(end, -1)) };
  const [wallets, summary, list, categories, rules, recurring] = await Promise.all([
    tracker.listWallets(user.id),
    tracker.monthSummary(user.id, month),
    tracker.listTransactions(user.id, { ...range, limit: 50 }),
    tracker.listCategories(),
    tracker.listRules(user.id),
    tracker.listRecurring(user.id),
  ]);
  return (
    <>
      <TopBar search="Search transactions, payees, notes…" initials={initials(user.name)} />
      <TransactionsView
        key={q} // a new search from the top bar starts the filters afresh
        initialQuery={q}
        wallets={wallets}
        summary={summary}
        transactions={list}
        categories={categories}
        rules={rules}
        recurring={recurring}
        today={ymd(today())}
        monthRange={range}
      />
    </>
  );
}
