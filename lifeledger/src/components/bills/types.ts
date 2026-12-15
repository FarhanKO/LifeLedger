// Shapes the bills API returns (types only — taken from the service functions).
import type * as moneyCalendar from "@/server/engine/calendar/service";
import type * as bills from "@/server/modules/bills/service";

export type CalendarMonth = Awaited<ReturnType<typeof moneyCalendar.month>>;
export type CalendarItem = CalendarMonth["weeks"][number][number]["items"][number];
export type CalendarPlan = CalendarMonth["weeks"][number][number]["plans"][number];
export type Upcoming = Awaited<ReturnType<typeof bills.upcoming>>;
export type UpcomingItem = Upcoming["items"][number];
export type BalanceCheck = Awaited<ReturnType<typeof bills.balanceCheck>>;
export type BigEvent = Awaited<ReturnType<typeof bills.listEvents>>[number];
export type CalendarStatus = Awaited<ReturnType<typeof bills.calendarStatus>>;
export type Bill = Awaited<ReturnType<typeof bills.listBills>>[number];
