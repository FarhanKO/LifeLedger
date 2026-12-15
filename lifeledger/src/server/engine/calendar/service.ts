// Money calendar: the Bills & Calendar month grid plus every other dated plan in the app —
// goal deadlines (Goals), planned life events (Life Events), festivals (Budget · Festival Shield) and
// Dhar-Dena IOU due dates (Debts & IOUs). Loan installments are already bills, so they come with the bills.
// It lives in the engine layer because it reads several modules, and the bills module is itself used by
// budget and debt (so bills can't import them back). The same dates are pushed to Google Calendar on sync.
import { addDays, monthKey, parseYmd, today, ymd } from "@/server/core/time";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as debt from "@/server/modules/debt/service";
import * as goals from "@/server/modules/goals/service";
import * as lifeevents from "@/server/modules/lifeevents/service";

/** goal = violet box · life = amber box · festival = blue box · iou = a due date (pill), like a bill. */
export type DateKind = "goal" | "life" | "festival" | "iou";
/** DONE = reached / settled / already happened; OVERDUE = the date passed and it is still open. */
export type DateStatus = "DUE" | "OVERDUE" | "DONE";

export type MoneyDate = {
  key: string; kind: DateKind; id: string; date: string; label: string; title: string;
  amountText: string; status: DateStatus; href: string;
};

/** Every dated plan of the user, from all the features above. */
export async function moneyDates(userId: string): Promise<MoneyDate[]> {
  const t = ymd(today());
  const [goalList, plans, festivals, ledger] = await Promise.all([
    goals.list(userId).then((r) => r.goals).catch(() => []),
    lifeevents.list(userId).then((r) => r.plans).catch(() => []),
    budget.listFestivals(userId).catch(() => []),
    debt.ledger(userId).catch(() => null),
  ]);
  const open = (date: string, done: boolean): DateStatus => (done ? "DONE" : date < t ? "OVERDUE" : "DUE");
  const out: MoneyDate[] = [];

  for (const g of goalList) {
    if (g.lifeEventId && plans.some((p) => p.id === g.lifeEventId)) continue; // shown once, as its life event
    out.push({
      key: `goal:${g.id}`, kind: "goal", id: g.id, date: g.targetDate, label: g.name,
      title: `Goal deadline · ${g.name}`, amountText: `${g.savedText} of ${g.targetText}`,
      status: open(g.targetDate, g.status.key === "DONE"), href: "/goals",
    });
  }
  for (const p of plans) {
    const date = p.status === "HAPPENED" && p.happenedOn ? p.happenedOn : p.eventDate;
    out.push({
      key: `life:${p.id}`, kind: "life", id: p.id, date, label: p.name,
      title: `Life event · ${p.name}`, amountText: p.result ? `${p.result.futureCostText} needed` : "Happened",
      // A planned event is never "overdue": its date is the event itself.
      status: p.status === "HAPPENED" ? "DONE" : "DUE", href: "/life-events",
    });
  }
  for (const f of festivals) {
    out.push({
      key: `festival:${f.id}`, kind: "festival", id: f.id, date: f.date, label: f.name,
      title: `Festival budget · ${f.name}`, amountText: `Vault ${f.vaultText}`,
      status: f.past ? "DONE" : "DUE", href: "/budget",
    });
  }
  for (const l of ledger?.loans ?? []) {
    const lent = l.direction === "LENT";
    const label = lent ? `${l.contact.name} pays back` : `Repay ${l.contact.name}`;
    out.push({
      key: `iou:${l.id}`, kind: "iou", id: l.id, date: l.dueOn, label,
      title: lent ? `${l.contact.name} owes you` : `You owe ${l.contact.name}`,
      amountText: l.outstandingText, status: open(l.dueOn, l.settledOn !== null), href: "/debts",
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Colour of a whole day box: red when something is overdue, else the colour of the plan on that day. */
const FILL_ORDER: DateKind[] = ["goal", "life", "festival"];
type Fill = "red" | "violet" | "amber" | "blue" | null;
const FILL: Record<string, Fill> = { goal: "violet", life: "amber", festival: "blue" };

/** The bills month grid with every other feature's dates added to each day. */
export async function month(userId: string, monthText = monthKey(today())) {
  const [grid, dates] = await Promise.all([bills.calendarMonth(userId, monthText), moneyDates(userId)]);
  const byDay = Map.groupBy(dates, (d) => d.date);
  const weeks = grid.weeks.map((week) => week.map((day) => {
    const plans = byDay.get(day.date) ?? [];
    const overdue = day.items.some((i) => i.status === "OVERDUE") || plans.some((p) => p.status === "OVERDUE");
    const main = FILL_ORDER.find((k) => plans.some((p) => p.kind === k));
    const fill: Fill = overdue ? "red" : main ? FILL[main] : null;
    return { ...day, plans, fill };
  }));
  const inMonth = dates.filter((d) => d.date.startsWith(monthText));
  return {
    ...grid,
    weeks,
    counts: {
      ...grid.counts,
      overdue: grid.counts.overdue + inMonth.filter((d) => d.status === "OVERDUE").length,
      plans: inMonth.filter((d) => d.kind !== "iou").length,
    },
  };
}

/** Push the open goals, life events, festivals and IOUs (today on, plus overdue ones) to Google Calendar. */
export async function pushOtherDates(userId: string) {
  const yesterday = ymd(addDays(today(), -1));
  const dates = (await moneyDates(userId)).filter((d) => d.status !== "DONE" && (d.date >= yesterday || d.status === "OVERDUE"));
  return bills.pushDates(userId, dates.map((d) => ({
    key: d.key,
    title: `${d.title} · ${d.amountText}`,
    description: `LifeLedger ${d.kind === "iou" ? "IOU due date" : "plan"} — open it in the app: ${d.href}`,
    date: parseYmd(d.date),
  })));
}

/** "Sync with Google": bills and big events (bills module), then every other dated plan. */
export async function sync(userId: string) {
  const status = await bills.syncCalendar(userId);
  const extra = await pushOtherDates(userId);
  return { ...status, otherDates: extra.pushed, summary: `${status.summary} · ${extra.pushed} goals, events and IOUs` };
}
