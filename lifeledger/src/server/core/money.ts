// Money helpers. Every amount in LifeLedger is integer paisa in a bigint (৳1 = 100 paisa),
// so we never get floating-point rounding errors. These functions are pure, which means
// both server code and React components can import this file.

export type Paisa = bigint;

/** Taka (number or text like "1,420.50") → paisa. Parses the text, so 0.1 + 0.2 problems can't happen. */
export function toPaisa(taka: number | string): Paisa {
  const text = String(taka).replace(/[,৳\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) throw new Error(`Invalid amount: ${taka}`);
  const negative = text.startsWith("-");
  const [whole, frac = ""] = text.replace("-", "").split(".");
  const paisa = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  return negative ? -paisa : paisa;
}

/** A taka number from JSON or a DTO (e.g. 1420.5) → paisa. Rounds to 2 decimals first so 0.1 + 0.2 can't break it. */
export function takaToPaisa(taka: number): Paisa {
  return toPaisa(taka.toFixed(2));
}

/** Paisa → taka as a JS number. Only used at the edge (JSON responses, chart values). */
export function toTaka(p: Paisa): number {
  return Number(p) / 100;
}

/** Bangladeshi digit grouping: last 3 digits, then groups of 2 → "2,00,000". */
function groupLakh(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** 20000000n → "৳2,00,000". Paisa are shown only when the amount is not whole. */
export function formatBDT(p: Paisa, opts: { sign?: boolean } = {}): string {
  const negative = p < 0n;
  const abs = negative ? -p : p;
  const whole = groupLakh((abs / 100n).toString());
  const frac = abs % 100n;
  const body = frac === 0n ? whole : `${whole}.${frac.toString().padStart(2, "0")}`;
  const sign = negative ? "−" : opts.sign ? "+" : "";
  return `${sign}৳${body}`;
}

/** Same as formatBDT but for a taka number (used by client components that got JSON). */
export function formatTaka(taka: number, opts: { sign?: boolean } = {}): string {
  return formatBDT(takaToPaisa(taka), opts);
}

/** Short chart label: 13911000n → "1.39L", 5000000n → "50k". */
export function formatShort(p: Paisa): string {
  const taka = Math.abs(toTaka(p));
  const sign = p < 0n ? "−" : "";
  if (taka >= 100000) return `${sign}${(taka / 100000).toFixed(2).replace(/\.?0+$/, "")}L`;
  if (taka >= 1000) return `${sign}${Math.round(taka / 1000)}k`;
  return `${sign}${taka}`;
}

export function sumPaisa(values: Paisa[]): Paisa {
  return values.reduce((a, b) => a + b, 0n);
}

/** Round to the nearest step, e.g. roundTo(291_667n, 10_000n) → 290_000n (nearest ৳100). */
export function roundTo(p: Paisa, step: Paisa): Paisa {
  return ((p + step / 2n) / step) * step;
}

/** Round up to the next step, e.g. ৳2,069 → ৳2,100 with a ৳100 step. */
export function ceilTo(p: Paisa, step: Paisa): Paisa {
  return ((p + step - 1n) / step) * step;
}

/** Whole-number percentage of part / whole (0 when whole is 0). */
export function percent(part: Paisa, whole: Paisa): number {
  if (whole === 0n) return 0;
  return Math.round((Number(part) / Number(whole)) * 100);
}
