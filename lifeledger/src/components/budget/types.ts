// Shapes the budget screen receives. They are the service's own return types (type-only import:
// nothing from the server is bundled into the browser).
import type * as budget from "@/server/modules/budget/service";

export type Budget = Awaited<ReturnType<typeof budget.getBudget>>;
export type Line = Budget["groups"][number]["lines"][number];
export type Preview = Awaited<ReturnType<typeof budget.rebalance>>;
export type Festival = Awaited<ReturnType<typeof budget.listFestivals>>[number];
export type FestivalTemplate = Awaited<ReturnType<typeof budget.festivalTemplates>>[number];
export type TradeOff = Awaited<ReturnType<typeof budget.tradeOff>>;
export type WalletOption = { id: string; name: string; balanceText: string };
export type MoneyFlow = Awaited<ReturnType<typeof budget.moneyFlow>>;
