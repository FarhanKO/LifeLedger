// Shapes the tracker API returns (types only — taken straight from the service functions).
import type * as tracker from "@/server/modules/tracker/service";

export type WalletList = Awaited<ReturnType<typeof tracker.listWallets>>;
export type Wallet = WalletList["wallets"][number];
export type Summary = Awaited<ReturnType<typeof tracker.monthSummary>>;
export type TransactionList = Awaited<ReturnType<typeof tracker.listTransactions>>;
export type Transaction = TransactionList["transactions"][number];
export type Category = Awaited<ReturnType<typeof tracker.listCategories>>[number];
export type Rule = Awaited<ReturnType<typeof tracker.listRules>>[number];
export type Suggestion = Awaited<ReturnType<typeof tracker.suggest>>;
export type DuplicatePair = Awaited<ReturnType<typeof tracker.findDuplicates>>["pairs"][number];

export const BUCKETS = [
  { value: "ESSENTIALS", label: "Essentials" },
  { value: "DISCRETIONARY", label: "Discretionary" },
  { value: "DEBT", label: "Debt" },
  { value: "SAVINGS", label: "Savings" },
  { value: "GOALS", label: "Goals" },
] as const;

export const bucketLabel = (b: string | null) => BUCKETS.find((x) => x.value === b)?.label ?? "Income";

export type Recurring = Awaited<ReturnType<typeof tracker.listRecurring>>[number];

/** Payment methods from the requirement: cash, bKash, Nagad, card or bank. */
export const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "CARD", label: "Card" },
  { value: "BANK", label: "Bank transfer" },
] as const;
