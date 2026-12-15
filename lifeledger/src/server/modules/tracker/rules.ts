// Tracker maths and decisions. Pure functions only (no database), so they are easy to unit-test.
import type { Bucket, PayMethod, RuleStatus, TxType, WalletType } from "@/generated/prisma/enums";
import { percent, sumPaisa, type Paisa } from "@/server/core/money";

// ── Smart categorisation ────────────────────────────────────────────

/** Lower-case words of a description, punctuation removed: "Chaldal.com order" → ["chaldal", "com", "order"]. */
function words(description: string): string[] {
  return description.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
}

/** Words banks and bKash/Nagad print around the merchant's name. They say nothing about who was paid. */
const STATEMENT_NOISE = new Set([
  "pos", "purchase", "payment", "pay", "paid", "bill", "trx", "txn", "ref", "atm", "npsb", "beftn", "rtgs", "eftn", "fund",
  "transfer", "trf", "ft", "si", "to", "from", "via", "by", "for", "at", "the", "of", "and", "debit", "credit", "dr", "cr",
  "card", "visa", "master", "dhaka", "bd", "ltd", "limited", "online", "merchant", "send", "sent", "received", "money",
  "cash", "in", "out", "add", "recharge", "withdrawal", "deposit", "standing", "instruction", "chq", "cheque",
]);

/** The words that identify a merchant: "POS PURCHASE SHWAPNO GULSHAN-1" → ["shwapno", "gulshan"]. Numbers are dropped too. */
export function keyWords(description: string): string[] {
  return [...new Set(words(description).filter((w) => w.length > 1 && !/^\d+$/.test(w) && !STATEMENT_NOISE.has(w)))];
}

/** The merchant part of a description, its first meaningful word: "Pathao ride to Banani" → "pathao", "POS SHWAPNO" → "shwapno". */
export function merchantKey(description: string): string {
  return keyWords(description)[0] ?? words(description)[0] ?? "";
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
  // Taxable income the tax planner reads (only used for income entries: the category kind must match).
  interest: "Interest & profit",
  tenant: "Rental income",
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

/** Accepts 2026-11-09, 09/11/2026 or 09-11-2026 (day first, as on BD statements). A time after the date is ignored. */
export function normaliseDate(text: string): string | null {
  const date = text.trim().split(/[ T]/)[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const dmy = date.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return null;
}

export type CsvMapping = { date: string; description: string; amount: string; type?: string; ref?: string };
export type CsvRow = { line: number; day: string; description: string; amount: Paisa; type: TxType; ref?: string };

/** Type-column words meaning money went out: bank "Dr"/"Debit", bKash/Nagad "Send Money", "Payment", "Cash Out"… */
const MONEY_OUT = /^(dr|debit|out|expense|withdrawal)$|send money|payment|pay bill|cash out|recharge|purchase|transfer to/i;
/** Plain debit/credit markers. Any other type text ("Cash Out", "Add Money") is kept in front of the description. */
const DR_CR = /^(dr|cr|debit|credit|in|out|expense|income|withdrawal|deposit)$/i;

/**
 * Turns CSV text into rows using the user's column mapping (header name → our field).
 * A negative amount, or a type such as "Debit" or "Send Money", is an expense. The optional reference column
 * holds the bank's reference number or the bKash/Nagad TrxID.
 */
export function mapCsv(text: string, mapping: CsvMapping, toPaisa: (v: string) => Paisa) {
  const [header = [], ...body] = parseCsv(text);
  const col = (name?: string) => (name ? header.findIndex((h) => h.toLowerCase() === name.toLowerCase()) : -1);
  const idx = { date: col(mapping.date), description: col(mapping.description), amount: col(mapping.amount), type: col(mapping.type), ref: col(mapping.ref) };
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
    if (amount === 0n) return errors.push({ line, message: "Zero amount" });
    const typeText = idx.type >= 0 ? (cells[idx.type] ?? "").trim() : "";
    const ref = idx.ref >= 0 ? (cells[idx.ref] ?? "").trim() : "";
    rows.push({
      line,
      day,
      description: typeText && !DR_CR.test(typeText) ? `${typeText} · ${description}` : description,
      amount: amount < 0n ? -amount : amount,
      type: amount < 0n || MONEY_OUT.test(typeText) ? "EXPENSE" : "INCOME",
      ref: ref || undefined,
    });
  });
  return { header, rows, errors };
}

// ── CSV import: duplicate and transfer detection ────────────────────
// A statement line can be (1) a line imported before, (2) something the user already recorded by hand,
// through a bill, a recurring entry or a transfer, (3) money moved between the user's own wallets, or (4) new.

/**
 * The identity of each statement line, saved on the transaction it becomes (or is matched to), so importing the
 * same or an overlapping statement again finds it at once. A bank reference or bKash/Nagad TrxID is unique, so it
 * wins. Without one: date + type + amount + text, numbered so two genuinely identical lines (two ৳20 rickshaw
 * fares on one day) stay two lines.
 */
export function statementKeys(rows: { day: string; type: TxType; amount: Paisa; description: string; ref?: string }[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (r.ref) return `ref:${r.ref.toUpperCase().replace(/\s+/g, "")}`;
    const base = `${r.day}|${r.type}|${r.amount}|${words(r.description).join(" ")}`;
    seen.set(base, (seen.get(base) ?? 0) + 1);
    return `${base}#${seen.get(base)}`;
  });
}

/** A merchant word two descriptions share ("Shwapno" and "POS PURCHASE SHWAPNO GULSHAN" → "shwapno"), or null. */
export function sharedWord(a: string, b: string): string | null {
  const inB = new Set(keyWords(b));
  return keyWords(a).find((w) => inB.has(w)) ?? null;
}

/** Whole days between two "YYYY-MM-DD" dates. */
export function daysApart(a: string, b: string): number {
  return Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000);
}

/** Banks post card payments and transfers a day or two late, so an entry and its statement line may be this far apart. */
export const MATCH_DAYS = 3;

/** "Other" says nothing about what was bought, so it never counts as evidence. */
const GENERIC_CATEGORIES = ["Other", "Other income"];

export type StatementLine = { line: number; key: string; day: string; type: TxType; amount: Paisa; description: string; categoryName: string };

/** Something already in the ledger that a statement line might repeat. */
export type LedgerEntry = {
  id: string;
  kind: "entry" | "transfer"; // a transaction, or a transfer between two of the user's wallets
  walletId: string;
  day: string;
  type: TxType; // for a transfer: as seen from the statement's wallet (money in or out)
  amount: Paisa;
  description: string;
  categoryName: string;
  tied: boolean; // already matched to a statement line
  locked: boolean; // part of a bill, debt, IOU or goal payment, so never deleted to make a transfer
};

export type OwnWallet = { id: string; name: string };

export type LinePlan =
  | { status: "NEW" }
  | { status: "DUPLICATE"; reason: string }
  | { status: "MATCH"; reason: string; confidence: number; entry: LedgerEntry }
  | { status: "TRANSFER"; reason: string; confidence: number; otherWalletId: string; mirror: LedgerEntry | null };

type Comparable = { walletId: string; day: string; type: TxType; amount: Paisa; description: string; categoryName: string };

/**
 * How sure we are (0–99 %) that two records are one payment: the same amount and direction count 40, a shared
 * merchant word 35 (40 with the same category too) or only the same category 20, close dates up to 20 (same day 20,
 * 1 day 15, 2 days 8), and the same wallet 5.
 */
export function matchConfidence(e: { gap: number; word: boolean; sameCategory: boolean; sameWallet: boolean }): number {
  const evidence = e.word ? (e.sameCategory ? 40 : 35) : e.sameCategory ? 20 : 0;
  const closeness = [20, 15, 8][e.gap] ?? 0;
  return Math.min(99, 40 + evidence + closeness + (e.sameWallet ? 5 : 0));
}

/**
 * Do two records look like the same payment? It needs the same direction, the exact amount, dates at most
 * MATCH_DAYS apart and some sign it is the same thing: a shared merchant word, the same category, or (only in
 * the same wallet) the same day. Returns how sure we are and why, or null.
 */
export function compareRecords(x: Comparable, y: Comparable) {
  if (x.type !== y.type || x.amount !== y.amount) return null;
  const gap = daysApart(x.day, y.day);
  if (gap > MATCH_DAYS) return null;
  const word = sharedWord(x.description, y.description);
  const sameCategory = x.categoryName === y.categoryName && !GENERIC_CATEGORIES.includes(x.categoryName);
  const sameWallet = x.walletId === y.walletId;
  if (!word && !sameCategory && (gap > 0 || !sameWallet)) return null; // the amount alone is not enough
  const evidence = word ? `both say "${word}"` : sameCategory ? `both ${x.categoryName}` : null;
  const when = gap === 0 ? "same day" : `${gap} day${gap > 1 ? "s" : ""} apart`;
  return {
    confidence: matchConfidence({ gap, word: word !== null, sameCategory, sameWallet }),
    reason: ["Same amount", when, evidence].filter(Boolean).join(", "),
  };
}

/** Keeps the most confident pairs, each record in one pair at most. */
function bestPairs<P extends { confidence: number }>(pairs: P[], ids: (p: P) => [string, string]): P[] {
  const used = new Set<string>();
  return [...pairs]
    .sort((p, q) => q.confidence - p.confidence)
    .filter((p) => {
      const [x, y] = ids(p);
      if (used.has(x) || used.has(y)) return false;
      used.add(x).add(y);
      return true;
    });
}

/** Pairs statement lines with entries the user already recorded (compareRecords). The most confident pairs go first. */
export function matchEntries(walletId: string, lines: StatementLine[], entries: LedgerEntry[]) {
  const pairs: { line: number; entry: LedgerEntry; confidence: number; reason: string }[] = [];
  for (const line of lines) {
    for (const entry of entries) {
      if (entry.tied) continue; // already matched to another statement line
      const found = compareRecords({ ...line, walletId }, entry);
      if (found) pairs.push({ line: line.line, entry, ...found });
    }
  }
  const matched = new Map<number, { entry: LedgerEntry; reason: string; confidence: number }>();
  for (const p of bestPairs(pairs, (p) => [`line:${p.line}`, p.entry.id])) matched.set(p.line, { entry: p.entry, reason: p.reason, confidence: p.confidence });
  return matched;
}

/** Statement words for moving money between your own accounts: bKash "Add Money", "Cash Out", bank "Fund Transfer", ATM. */
const TRANSFER_WORDS = /add money|cash in|cash out|transfer|atm|withdraw|deposit/i;

/** Words in a wallet's name too general to identify it ("DBBL Bank" is found by "dbbl", not "bank"). */
const GENERIC_WALLET_WORDS = ["bank", "wallet", "account", "mobile", "card"];

/** The user's wallet a description names: "Add Money · From DBBL Bank" → DBBL Bank; "ATM CASH WITHDRAWAL" → Cash. */
export function namedWallet(description: string, wallets: OwnWallet[]): OwnWallet | null {
  const said = new Set(words(description));
  return wallets.find((w) => words(w.name).some((n) => !GENERIC_WALLET_WORDS.includes(n) && said.has(n))) ?? null;
}

/**
 * Money moved between two of the user's wallets (bank → bKash "Add Money", bKash "Cash Out", an ATM withdrawal)
 * appears on both statements. Imported as an expense and an income it would inflate both, so it becomes one
 * transfer. The other side is an entry already in another wallet (opposite direction, same amount, close date),
 * or, if that isn't there yet, the wallet the description names.
 */
export function findTransfer(walletId: string, line: StatementLine, otherWallets: OwnWallet[], entries: LedgerEntry[], taken: Set<string>) {
  const named = namedWallet(line.description, otherWallets);
  const hinted = named !== null || TRANSFER_WORDS.test(line.description);
  const mirror = entries
    .filter((e) =>
      e.kind === "entry" && !e.locked && !taken.has(e.id) && e.walletId !== walletId && otherWallets.some((w) => w.id === e.walletId) &&
      e.type !== line.type && e.amount === line.amount && daysApart(e.day, line.day) <= MATCH_DAYS &&
      (!named || e.walletId === named.id) && (hinted || TRANSFER_WORDS.test(e.description)))
    .sort((a, b) => daysApart(a.day, line.day) - daysApart(b.day, line.day))[0];
  if (mirror) {
    const name = otherWallets.find((w) => w.id === mirror.walletId)!.name;
    return { otherWalletId: mirror.walletId, mirror, confidence: 90, reason: `The other side is "${mirror.description}" in ${name}` };
  }
  if (named) return { otherWalletId: named.id, mirror: null, confidence: 75, reason: `Mentions your ${named.name} wallet` };
  return null;
}

/**
 * Decides what every line of a statement is, in order of certainty:
 * DUPLICATE (imported before) → MATCH (already recorded by the user) → TRANSFER (between own wallets) → NEW.
 */
export function planStatement(
  walletId: string,
  lines: StatementLine[],
  ledger: { savedKeys: Set<string>; entries: LedgerEntry[]; otherWallets: OwnWallet[] },
): Map<number, LinePlan> {
  const plans = new Map<number, LinePlan>();

  // 1. Certain duplicates: the same line was imported before, or the same reference appears twice in this file.
  const inFile = new Set<string>();
  const rest: StatementLine[] = [];
  for (const line of lines) {
    if (ledger.savedKeys.has(line.key)) plans.set(line.line, { status: "DUPLICATE", reason: "Already imported from an earlier statement" });
    else if (inFile.has(line.key)) plans.set(line.line, { status: "DUPLICATE", reason: "The same reference appears twice in this file" });
    else { inFile.add(line.key); rest.push(line); }
  }

  // 2. Lines the user already recorded: by hand, through a bill or recurring entry, or as a transfer.
  const taken = new Set<string>();
  for (const [lineNo, match] of matchEntries(walletId, rest, ledger.entries)) {
    plans.set(lineNo, { status: "MATCH", ...match });
    taken.add(match.entry.id);
  }

  // 3. Money moved between the user's own wallets. 4. Everything else is new.
  for (const line of rest) {
    if (plans.has(line.line)) continue;
    const transfer = findTransfer(walletId, line, ledger.otherWallets, ledger.entries, taken);
    if (transfer?.mirror) taken.add(transfer.mirror.id);
    plans.set(line.line, transfer ? { status: "TRANSFER", ...transfer } : { status: "NEW" });
  }
  return plans;
}

// ── Duplicate review ────────────────────────────────────────────────
// The same payment recorded twice inside the ledger: a double tap on Save, a bill paid and also typed in,
// a statement line imported "anyway".

/** An order-free key for a pair of entries, used to remember "keep both". */
export const pairKey = (a: string, b: string) => [a, b].sort().join("+");

export type DuplicatePair = { a: LedgerEntry; b: LedgerEntry; confidence: number; reason: string };

/**
 * Entries that look like the same payment (compareRecords), most confident first, each entry in one pair at most.
 * Two entries a statement confirmed separately are real (the bank shows two), and pairs the user kept are skipped.
 */
export function findDuplicatePairs(entries: LedgerEntry[], kept: Set<string>): DuplicatePair[] {
  const pairs: DuplicatePair[] = [];
  entries.forEach((a, i) => {
    for (const b of entries.slice(i + 1)) {
      if (a.kind !== "entry" || b.kind !== "entry" || (a.tied && b.tied) || kept.has(pairKey(a.id, b.id))) continue;
      const found = compareRecords(a, b);
      if (found) pairs.push({ a, b, ...found });
    }
  });
  return bestPairs(pairs, (p) => [p.a.id, p.b.id]);
}

/**
 * Which duplicate survives a merge: one a bill, debt, IOU or goal payment uses (deleting it would undo that
 * payment), else one a statement confirmed, else the first. Null when both are such payments.
 */
export function mergeOrder(a: LedgerEntry, b: LedgerEntry): { keep: LedgerEntry; drop: LedgerEntry } | null {
  if (a.locked && b.locked) return null;
  if (b.locked || (!a.locked && b.tied && !a.tied)) return { keep: b, drop: a };
  return { keep: a, drop: b };
}
