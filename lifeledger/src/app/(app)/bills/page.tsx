// 02 · Recurring Bills & Payment Calendar + Big-Event Countdown (Member 1 · MD Farhan).
import { TopBar } from "@/components/shell/TopBar";
import { BillsView } from "@/components/bills/BillsView";
import { initials } from "@/components/ui/initials";
import { monthKey, today } from "@/server/core/time";
import * as moneyCalendar from "@/server/engine/calendar/service";
import { pageUser } from "@/server/engine/policy/auth";
import * as bills from "@/server/modules/bills/service";
import * as tracker from "@/server/modules/tracker/service";

export default async function BillsPage() {
  const user = await pageUser();
  const [calendar, upcoming, balance, events, calendarStatus, wallets, categories] = await Promise.all([
    moneyCalendar.month(user.id, monthKey(today())), // bills + goals, life events, festivals and IOUs
    bills.upcoming(user.id, 30),
    bills.balanceCheck(user.id),
    bills.listEvents(user.id),
    bills.calendarStatus(user.id),
    tracker.listWallets(user.id),
    tracker.listCategories(),
  ]);
  return (
    <>
      <TopBar search="Search bills, payees, events…" initials={initials(user.name)} />
      <BillsView
        calendar={calendar}
        upcoming={upcoming}
        balance={balance}
        events={events}
        calendarStatus={calendarStatus}
        wallets={wallets.wallets}
        categories={categories.filter((c) => c.kind === "EXPENSE")}
      />
    </>
  );
}
