// Tracker maths and decisions. Pure functions only (no database), so they are easy to unit-test.
import type { Bucket, PayMethod, RuleStatus, TxType, WalletType } from "@/generated/prisma/enums";
import { percent, sumPaisa, type Paisa } from "@/server/core/money";

// ── Smart categorisation ────────────────────────────────────────────

/** The merchant part of a description: "Pathao ride to Banani" → "pathao". */
export function merchantKey(description: string): string {
  const words = description.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().split(/\s+/);
  return words[0] ?? "";
}

/** Keywords every user gets on day one. Learned rules (per user) win over these. */
export const BUILT_IN_KEYWORDS: Record<string, string> = {
  shwapno: "Groceries",
  chaldal: "Groceries",
  meena: "Groceries",
  bazar: "Groceries",
  foodpanda: "Eating out",
  chillox: "Eating out",
  kfc: "Eating out",
  uber: "Transport",
  obhai: "Transport",
  desco: "Utilities",
  dpdc: "Utilities",
  titas: "Utilities",
  wasa: "Utilities",
  link3: "Utilities",
  gp: "Mobile recharge",
  robi: "Mobile recharge",
  netflix: "Subscriptions",
  aarong: "Clothing",
  lazz: "Health",
  upwork: "Freelance income",
  fiverr: "Freelance income",
};

/** A rule auto-applies once the user has tagged the same merchant this many times. */
export const LEARN_AFTER = 2;

export type LearnedRule = { keyword: string; categoryName: string; status: RuleStatus };

/** Best category for a description: a learned rule first, then the built-in keywords. */
export function suggestCategory(
  description: string,
  learned: LearnedRule[],
): { categoryName: string; via: "learned rule" | "built-in keyword" } | null {
  const key = merchantKey(description);
  const rule = learned.find((r) => r.keyword === key && r.status !== "PENDING");
  if (rule) return { categoryName: rule.categoryName, via: "learned rule" };
  if (BUILT_IN_KEYWORDS[key]) return { categoryName: BUILT_IN_KEYWORDS[key], via: "built-in keyword" };
  return null;
}

/** Status after one more manual tag. A rule the user already kept stays kept. */
export function nextRuleStatus(hits: number, current?: RuleStatus): RuleStatus {
  if (current === "KEPT") return "KEPT";
  return hits >= LEARN_AFTER ? "LEARNED" : "PENDING";
}

// ── Wallets ─────────────────────────────────────────────────────────

/** How a transaction changes its wallet balance. */
export function balanceEffect(type: TxType, amount: Paisa): Paisa {
  return type === "INCOME" ? amount : -amount;
}

/** Default payment method when the user doesn't pick one. */
export function defaultMethod(wallet: { name: string; type: WalletType }): PayMethod {
  if (wallet.type === "CASH") return "CASH";
  if (wallet.type === "BANK") return "BANK";
  return wallet.name.toLowerCase().includes("nagad") ? "NAGAD" : "BKASH";
}

// ── Recurring entries ───────────────────────────────────────────────

/** First run of a new monthly rule: this month if the day is still ahead, otherwise next month (clamped to month length). */
export function firstRunOn(today: Date, dayOfMonth: number): Date {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const clamp = (year: number, month0: number) => Math.min(dayOfMonth, new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate());
  const thisMonth = new Date(Date.UTC(y, m, clamp(y, m)));
  if (thisMonth > today) return thisMonth;
  return new Date(Date.UTC(y, m + 1, clamp(y, m + 1)));
}

// ── Monthly bucket split ────────────────────────────────────────────

export const BUCKET_ORDER: Bucket[] = ["ESSENTIALS", "DISCRETIONARY", "DEBT", "SAVINGS", "GOALS"];

export type SummaryRow = { type: TxType; bucket: Bucket | null; amount: Paisa };

export function monthSplit(rows: SummaryRow[]) {
  const income = sumPaisa(rows.filter((r) => r.type === "INCOME").map((r) => r.amount));
  const expenses = rows.filter((r) => r.type === "EXPENSE");
  const spent = sumPaisa(expenses.map((r) => r.amount));
  const buckets = BUCKET_ORDER.map((bucket) => {
    const amount = sumPaisa(expenses.filter((r) => r.bucket === bucket).map((r) => r.amount));
    return { bucket, amount, percent: percent(amount, spent) };
  });
  return { income, spent, surplus: income - spent, buckets };
}

// ── CSV import ──────────────────────────────────────────────────────

/** Same day + same amount + same merchant = probably the same transaction. */
export function dedupeKey(day: string, amount: Paisa, description: string): string {
  return `${day}|${amount}|${merchantKey(description)}`;
}

/** Minimal CSV parser: commas, quoted fields ("a, b") and doubled quotes ("") inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted && ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) { cells.push(cell.trim()); cell = ""; }
      else cell += ch;
    }
    cells.push(cell.trim());
    rows.push(cells);
  }
  return rows;
}

/** Accepts 2026-11-09, 09/11/2026 or 09-11-2026 (day first, as on BD bank statements). */
export function normaliseDate(text: string): string | null {
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return text;
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return null;
}

export type CsvMapping = { date: string; description: string; amount: string; type?: string };
export type CsvRow = { line: number; day: string; description: string; amount: Paisa; type: TxType };

/**
 * Turns CSV text into rows using the user's column mapping (header name → our field).
 * A negative amount (or a type column saying "debit"/"expense") is an expense.
 */
export function mapCsv(text: string, mapping: CsvMapping, toPaisa: (v: string) => Paisa) {
  const [header = [], ...body] = parseCsv(text);
  const col = (name?: string) => (name ? header.findIndex((h) => h.toLowerCase() === name.toLowerCase()) : -1);
  const idx = { date: col(mapping.date), description: col(mapping.description), amount: col(mapping.amount), type: col(mapping.type) };
  const missing = (["date", "description", "amount"] as const).filter((k) => idx[k] < 0).map((k) => mapping[k]);
  if (missing.length) return { header, rows: [] as CsvRow[], errors: [{ line: 1, message: `Column not found: ${missing.join(", ")}` }] };

  const rows: CsvRow[] = [];
  const errors: { line: number; message: string }[] = [];
  body.forEach((cells, i) => {
    const line = i + 2; // +1 for the header, +1 because people count from 1
    const day = normaliseDate(cells[idx.date] ?? "");
    const description = (cells[idx.description] ?? "").trim();
    let amount: Paisa;
    try { amount = toPaisa(cells[idx.amount] ?? ""); } catch { errors.push({ line, message: "Bad amount" }); return; }
    if (!day) return errors.push({ line, message: "Bad date" });
    if (!description) return errors.push({ line, message: "Empty description" });
    const typeText = idx.type >= 0 ? (cells[idx.type] ?? "").toLowerCase() : "";
    const isExpense = amount < 0n || ["debit", "dr", "expense", "out"].includes(typeText);
    rows.push({ line, day, description, amount: amount < 0n ? -amount : amount, type: isExpense ? "EXPENSE" : "INCOME" });
  });
  return { header, rows, errors };
}
