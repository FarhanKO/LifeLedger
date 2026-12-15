// Household splits, settle-up, remittance yield and MFS cash-out maths (Member 4 · Shifat). Pure functions, unit-tested.
import { ceilTo, sumPaisa, type Paisa } from "@/server/core/money";

// ── Splitting a shared expense ──

/** Shares from percentages (× 100, adding up to 10,000). Rounding paisa go to the first members so the total is exact. */
export function splitByPercent(amount: Paisa, percentsX100: number[]): Paisa[] {
  const shares = percentsX100.map((p) => (amount * BigInt(p)) / 10_000n);
  let rest = amount - sumPaisa(shares);
  for (let i = 0; rest > 0n; i = (i + 1) % shares.length, rest--) shares[i] += 1n;
  return shares;
}

/** Equal split: 10,000 ÷ n each (the remainder goes to the first members). */
export function equalPercents(n: number): number[] {
  const base = Math.floor(10_000 / n);
  return Array.from({ length: n }, (_, i) => base + (i < 10_000 - base * n ? 1 : 0));
}

/** Income-proportional: a partner earning 60% of household income pays 60% of the bill. */
export function incomePercents(incomes: Paisa[]): number[] {
  const total = sumPaisa(incomes);
  if (total === 0n) return equalPercents(incomes.length);
  const raw = incomes.map((x) => Number((x * 10_000n) / total));
  raw[0] += 10_000 - raw.reduce((a, b) => a + b, 0); // put the rounding difference on the first member
  return raw;
}

/** Who owes whom: the biggest debtor pays the biggest creditor until every balance is zero (fewest payments). */
export function settleUp(balances: { memberId: string; balance: Paisa }[]) {
  const creditors = balances.filter((b) => b.balance > 0n).map((b) => ({ ...b }));
  const debtors = balances.filter((b) => b.balance < 0n).map((b) => ({ ...b, balance: -b.balance }));
  const payments: { from: string; to: string; amount: Paisa }[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => Number(b.balance - a.balance));
    debtors.sort((a, b) => Number(b.balance - a.balance));
    const c = creditors[0];
    const d = debtors[0];
    const amount = c.balance < d.balance ? c.balance : d.balance;
    payments.push({ from: d.memberId, to: c.memberId, amount });
    c.balance -= amount;
    d.balance -= amount;
    if (c.balance === 0n) creditors.shift();
    if (d.balance === 0n) debtors.shift();
  }
  return payments;
}

// ── Remittance Yield Tracker ──

export const INCENTIVE_PCT = 2.5; // government cash incentive on formal remittances

/**
 * Market BDT = foreign amount × the day's market rate. The spread is what the conversion rate cost; net BDT is what
 * was credited minus fees plus the 2.5% incentive (when it was credited). Yield = net ÷ market value.
 */
export function remittanceYield(x: { foreignCents: Paisa; creditedBdt: Paisa; fees: Paisa; marketRateX10000: number; incentiveCredited: boolean }) {
  const market = (x.foreignCents * BigInt(x.marketRateX10000)) / 10_000n; // cents × BDT-per-unit = paisa
  const spread = market - x.creditedBdt;
  const incentive = x.incentiveCredited ? (x.creditedBdt * 25n) / 1000n : 0n;
  const net = x.creditedBdt - x.fees + incentive;
  const creditedRate = Number(x.creditedBdt) / Number(x.foreignCents);
  return { market, spread, incentive, net, creditedRate, yieldPct: market > 0n ? Math.round((Number(net) / Number(market)) * 1000) / 10 : 0 };
}

/** Rank channels by their average yield over time. */
export function rankChannels(rows: { channelName: string; yieldPct: number; net: Paisa }[]) {
  const map = new Map<string, { total: number; count: number; net: Paisa }>();
  for (const r of rows) {
    const cur = map.get(r.channelName) ?? { total: 0, count: 0, net: 0n };
    map.set(r.channelName, { total: cur.total + r.yieldPct, count: cur.count + 1, net: cur.net + r.net });
  }
  return [...map.entries()]
    .map(([channelName, v]) => ({ channelName, avgYield: Math.round((v.total / v.count) * 10) / 10, count: v.count, net: v.net }))
    .sort((a, b) => b.avgYield - a.avgYield);
}

/**
 * Does this user get money from abroad? Yes if they ticked "Remittance" as an income source in the
 * assessment, or already recorded a transfer. Everyone else sees only the Income part of the page.
 */
export function receivesRemittance(x: { sources: string[]; transfers: number }): boolean {
  return x.sources.includes("Remittance") || x.transfers > 0;
}

export type CurrencyTransfer = { currency: string; foreignCents: bigint; market: Paisa; net: Paisa; lost: Paisa; yieldPct: number; channelName: string };

/**
 * One box per currency: how much arrived in that currency, what it became in taka and at what rate.
 * Rates are BDT per unit: net ÷ foreign amount (what you really got) vs market ÷ foreign amount.
 * The best channel is the one with the highest average yield for that currency. Largest total first.
 */
export function byCurrency(rows: CurrencyTransfer[]) {
  const groups = new Map<string, CurrencyTransfer[]>();
  for (const r of rows) groups.set(r.currency, [...(groups.get(r.currency) ?? []), r]);
  return [...groups.entries()]
    .map(([currency, list]) => {
      const foreignCents = list.reduce((a, r) => a + r.foreignCents, 0n);
      const net = sumPaisa(list.map((r) => r.net));
      const market = sumPaisa(list.map((r) => r.market));
      const avgYield = Math.round((list.reduce((a, r) => a + r.yieldPct, 0) / list.length) * 10) / 10;
      return {
        currency, count: list.length, foreignCents, net, market, lost: sumPaisa(list.map((r) => r.lost)), avgYield,
        yourRate: foreignCents > 0n ? Math.round((Number(net) / Number(foreignCents)) * 100) / 100 : 0,
        marketRate: foreignCents > 0n ? Math.round((Number(market) / Number(foreignCents)) * 100) / 100 : 0,
        bestChannel: rankChannels(list)[0]?.channelName ?? null,
      };
    })
    .sort((a, b) => Number(b.net - a.net));
}

// ── MFS cash-out optimizer ──

export type FeeRow = { provider: string; method: string; upTo: Paisa | null; rateBps: number; fixed: Paisa };

/** Fee for one withdrawal: the rate of the smallest tier that fits the amount. null = this method can't take it. */
export function withdrawalFee(amount: Paisa, rows: FeeRow[]): Paisa | null {
  const fits = rows.filter((r) => r.upTo === null || amount <= r.upTo).sort((a, b) => Number((a.upTo ?? 1n << 62n) - (b.upTo ?? 1n << 62n)));
  const tier = fits[0];
  if (!tier) return null;
  return tier.fixed + ceilTo((amount * BigInt(tier.rateBps)) / 10_000n, 100n); // rounded up to the taka
}

/**
 * Compare every provider + method for an amount. When a cheaper tier exists for smaller withdrawals,
 * also price splitting the amount into pieces that fit that tier, and flag the cheapest way overall.
 */
export function cashOutOptions(amount: Paisa, table: FeeRow[]) {
  const groups = new Map<string, FeeRow[]>();
  for (const r of table) groups.set(`${r.provider}|${r.method}`, [...(groups.get(`${r.provider}|${r.method}`) ?? []), r]);
  const options = [...groups.entries()].flatMap(([key, rows]) => {
    const [provider, method] = key.split("|");
    const single = withdrawalFee(amount, rows);
    const out: { provider: string; method: string; pieces: number; fee: Paisa }[] = [];
    if (single !== null) out.push({ provider, method, pieces: 1, fee: single });
    // Splitting: withdraw in pieces of each smaller tier's limit.
    for (const tier of rows.filter((r) => r.upTo !== null && r.upTo < amount)) {
      const pieces = Number((amount + tier.upTo! - 1n) / tier.upTo!);
      const each = amount / BigInt(pieces);
      const fees = Array.from({ length: pieces }, (_, i) => withdrawalFee(i === pieces - 1 ? amount - each * BigInt(pieces - 1) : each, rows));
      if (fees.every((f) => f !== null)) out.push({ provider, method, pieces, fee: sumPaisa(fees as Paisa[]) });
    }
    return out;
  });
  options.sort((a, b) => Number(a.fee - b.fee) || a.pieces - b.pieces);
  return options;
}
