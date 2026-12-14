// Settings rules (pure, unit-tested): the choices a user can make, the CSV export, and the checks
// before a password change or an account deletion.

export const LANGUAGES = ["en", "bn"] as const;
export const TEXT_SIZES = ["normal", "large"] as const;

/** Pages a user may open right after logging in (the value is the URL). */
export const START_PAGES = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/bills", label: "Bills & Calendar" },
  { href: "/budget", label: "Budget" },
  { href: "/goals", label: "Goals" },
  { href: "/emergency-fund", label: "Emergency Fund" },
] as const;
export type StartPage = (typeof START_PAGES)[number]["href"];

export type Display = { language: (typeof LANGUAGES)[number]; textSize: (typeof TEXT_SIZES)[number]; reduceMotion: boolean; startPage: StartPage };

/** What a user sees before they ever save Display settings (same as the table defaults). */
export const DEFAULT_DISPLAY: Display = { language: "en", textSize: "normal", reduceMotion: false, startPage: "/dashboard" };

/** A stored row → Display, falling back to the default for any value that is no longer allowed. */
export function displayFrom(row: { language: string; textSize: string; reduceMotion: boolean; startPage: string } | null): Display {
  if (!row) return DEFAULT_DISPLAY;
  const pick = <T extends string>(value: string, allowed: readonly T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback);
  return {
    language: pick(row.language, LANGUAGES, DEFAULT_DISPLAY.language),
    textSize: pick(row.textSize, TEXT_SIZES, DEFAULT_DISPLAY.textSize),
    reduceMotion: row.reduceMotion,
    startPage: pick(row.startPage, START_PAGES.map((p) => p.href), DEFAULT_DISPLAY.startPage),
  };
}

/**
 * One CSV cell. Cells with a comma, quote or line break are wrapped in quotes (quotes doubled).
 * Text that starts with = + - @ is prefixed with ' so Excel shows it instead of running it as a formula
 * ("CSV injection": a transaction note like =HYPERLINK(...) must stay plain text).
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export type CsvTransaction = { date: string; type: string; amountTaka: number; category: string; wallet: string; description: string; note: string | null; method: string };

/** Transactions → CSV text (header row first, Windows line endings so Excel opens it cleanly). */
export function transactionsCsv(rows: CsvTransaction[]): string {
  const header = ["Date", "Type", "Amount (BDT)", "Category", "Wallet", "Description", "Note", "Method"];
  const lines = rows.map((r) => [r.date, r.type, r.amountTaka, r.category, r.wallet, r.description, r.note, r.method].map(csvCell).join(","));
  return [header.join(","), ...lines].join("\r\n") + "\r\n";
}

/** "lifeledger-transactions-2026-11-09.csv" — the date is the user's "today" (Dhaka). */
export function exportFileName(kind: "data" | "transactions", isoDate: string): string {
  return `lifeledger-${kind}-${isoDate}.${kind === "data" ? "json" : "csv"}`;
}

/**
 * Why a password change is refused (null = allowed). An account made with Google has no password yet,
 * so it may set one without typing a current password.
 */
export function passwordChangeProblem(input: { hasPassword: boolean; currentCorrect: boolean; current?: string; next: string }): string | null {
  if (input.hasPassword && !input.current) return "Type your current password";
  if (input.hasPassword && !input.currentCorrect) return "Your current password is wrong";
  if (input.current && input.current === input.next) return "The new password must be different from the current one";
  return null;
}

/** Booking statuses that still involve a counsellor (a paid or pending session that hasn't happened yet). */
export const OPEN_BOOKING = ["PENDING", "AWAITING_PAYMENT", "CONFIRMED"];

/**
 * Why an account deletion is refused (null = allowed). The user must type DELETE, and a password
 * account must also give the right password, so a borrowed, unlocked laptop can't wipe the account.
 * An upcoming counsellor session must be cancelled first, so the counsellor isn't left waiting
 * and a paid session goes through the normal refund rules.
 */
export function deletionProblem(input: { confirm: string; hasPassword: boolean; passwordCorrect: boolean; upcomingSessions: number }): string | null {
  if (input.confirm.trim() !== "DELETE") return "Type DELETE in capital letters to confirm";
  if (input.hasPassword && !input.passwordCorrect) return "Your password is wrong";
  if (input.upcomingSessions > 0) return `Cancel your ${input.upcomingSessions === 1 ? "upcoming counsellor session" : `${input.upcomingSessions} upcoming counsellor sessions`} on the Sessions page first`;
  return null;
}

/** Households that go away with the account: the ones this user owns (members can't run one without its owner). */
export function householdsToDelete(memberships: { householdId: string; role: string }[]): string[] {
  return memberships.filter((m) => m.role === "OWNER").map((m) => m.householdId);
}
