// Exchange-rate adapter (Member 4 · Shifat). FX_MODE=fixture uses fixed rates (offline, no key).
// FX_MODE=live calls ExchangeRate-API (v6 with EXCHANGERATE_API_KEY, or the open endpoint without a key).
// Rates are cached in the FxRate table once per day and currency, so the API is called at most once a day.
import { prisma } from "@/server/infra/db";

export const CURRENCIES = ["USD", "EUR", "GBP", "SAR", "AED", "MYR"] as const;

/** BDT per one unit of each currency, used when FX_MODE is not "live" (and as the fallback if the API is down). */
const FIXTURE: Record<string, number> = { USD: 122.5, EUR: 133.2, GBP: 155.8, SAR: 32.65, AED: 33.35, MYR: 27.9 };

export const fxMode = () => (process.env.FX_MODE === "live" ? "live" : "fixture");

/** The API quotes everything per 1 USD, so BDT per unit of X = (BDT per USD) ÷ (X per USD). */
async function fetchLive(): Promise<Record<string, number>> {
  const key = process.env.EXCHANGERATE_API_KEY;
  const url = key ? `https://v6.exchangerate-api.com/v6/${key}/latest/USD` : "https://open.er-api.com/v6/latest/USD";
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`ExchangeRate API ${res.status}`);
  const body = (await res.json()) as { result?: string; conversion_rates?: Record<string, number>; rates?: Record<string, number> };
  const rates = body.conversion_rates ?? body.rates;
  if (body.result !== "success" || !rates?.BDT) throw new Error("ExchangeRate API returned no BDT rate");
  return Object.fromEntries(CURRENCIES.map((c) => [c, rates.BDT / rates[c]]));
}

/**
 * Market rates for a day as BDT × 10,000 (an integer, like money). Read from the cache, fetched and stored if missing.
 * Past days the cache doesn't have use the fixture, because the free API only gives today's rate.
 */
export async function ratesFor(day: Date, isToday: boolean): Promise<{ rates: Record<string, number>; source: string }> {
  const cached = await prisma.fxRate.findMany({ where: { day } });
  if (cached.length >= CURRENCIES.length) {
    return { rates: Object.fromEntries(cached.map((r) => [r.currency, r.bdtX10000])), source: cached[0].source };
  }
  let perUnit = FIXTURE;
  let source = "fixture";
  if (fxMode() === "live" && isToday) {
    try {
      perUnit = await fetchLive();
      source = "exchangerate-api";
    } catch (err) {
      console.error("FX fetch failed, using fixture rates", err);
    }
  }
  const rates = Object.fromEntries(CURRENCIES.map((c) => [c, Math.round(perUnit[c] * 10_000)]));
  for (const c of CURRENCIES) {
    await prisma.fxRate.upsert({ where: { day_currency: { day, currency: c } }, create: { day, currency: c, bdtX10000: rates[c], source }, update: {} });
  }
  return { rates, source };
}
