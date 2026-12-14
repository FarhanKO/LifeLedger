// Insights Engine rules (shared): Safe to Spend, ranking and feedback weights. Pure functions, unit-tested.
// The AI never computes any of this — it only puts these results into words.
import { formatBDT, type Paisa } from "@/server/core/money";

/**
 * Safe to Spend = income received − already spent − fixed bills due before the next payday
 * − planned savings and goal contributions still to make − the protected essentials budget still to spend.
 * Never below zero.
 */
export function safeToSpend(x: { incomeReceived: Paisa; spent: Paisa; billsBeforePayday: Paisa; savingsLeft: Paisa; essentialsLeft: Paisa; daysToPayday: number }) {
  const raw = x.incomeReceived - x.spent - x.billsBeforePayday - x.savingsLeft - x.essentialsLeft;
  const amount = raw > 0n ? raw : 0n;
  const perDay = x.daysToPayday > 0 ? amount / BigInt(x.daysToPayday) : amount;
  return { amount, perDay, short: raw < 0n ? -raw : 0n };
}

export type Candidate = { key: string; kind: string; title: string; detail: string; impact: Paisa; urgency: number; link: string; linkLabel: string };

/** Feedback weight per kind: each accept +0.2, each dismiss −0.3, kept between 0.3 and 2. */
export function weight(responses: string[]): number {
  const w = 1 + 0.2 * responses.filter((r) => r === "ACCEPTED").length - 0.3 * responses.filter((r) => r === "DISMISSED").length;
  return Math.min(2, Math.max(0.3, Math.round(w * 10) / 10));
}

/** Rank by impact (৳) × urgency (1–3) × feedback weight and keep the top three. */
export function rank(candidates: Candidate[], weights: Record<string, number>, limit = 3) {
  return candidates
    .map((c) => ({ ...c, score: (Number(c.impact) / 100) * c.urgency * (weights[c.kind] ?? 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** A bill more than 25% above its three-month average. */
export function billJump(name: string, latest: Paisa, previous: Paisa[]) {
  if (previous.length === 0) return null;
  const avg = previous.reduce((a, b) => a + b, 0n) / BigInt(previous.length);
  if (avg === 0n || latest * 100n <= avg * 125n) return null;
  const pct = Math.round(((Number(latest) - Number(avg)) / Number(avg)) * 100);
  return { pct, text: `Your ${name} bill (${formatBDT(latest)}) is ${pct}% higher than your 3-month average of ${formatBDT(avg)}.` };
}

// ── News & reads (NewsData.io) ──

/** Keyword lists per topic, checked in this order; the first topic with a match wins. */
const NEWS_TOPICS: [topic: string, words: string[]][] = [
  ["loans", ["loan", "interest rate", "policy rate", "credit", "borrow", "instalment", "installment", "emi"]],
  ["remittance", ["remittance", "exchange rate", "dollar", "forex", "migrant", "expatriate", "wage earner"]],
  ["tax", ["tax", "nbr", "vat", "return deadline"]],
  ["prices", ["price", "inflation", "lpg", "fuel", "electricity", "gas", "rice", "onion", "tariff"]],
  ["savings", ["savings", "sanchayapatra", "deposit", "fdr", "dps", "bond", "stock", "dse", "share market", "investment"]],
  ["banking", ["bank", "bkash", "nagad", "mfs", "mobile financial"]],
];

/**
 * Which money topic an article is about, from its title and description. A keyword must start a word
 * ("\b" before it), so "emi" matches "EMI" but not "remittance", while "loan" still matches "loans".
 */
export function newsTopic(title: string, description: string | null): string {
  const text = `${title} ${description ?? ""}`.toLowerCase();
  return NEWS_TOPICS.find(([, words]) => words.some((w) => new RegExp(`\\b${w}`).test(text)))?.[0] ?? "general";
}

/** Why a topic matters to this user (only topics they have something in). */
export type NewsInterests = Partial<Record<string, string>>;

/**
 * Personalised order: articles on the user's own topics first (score 2), other money topics next (1),
 * general business last (0); newest first within the same score. Each item says why it was picked.
 */
export function rankNews<T extends { topic: string; publishedAt: Date }>(articles: T[], interests: NewsInterests, limit = 4) {
  const score = (a: T) => (interests[a.topic] ? 2 : a.topic === "general" ? 0 : 1);
  return [...articles]
    .sort((a, b) => score(b) - score(a) || b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, limit)
    .map((a) => ({ ...a, why: interests[a.topic] ?? null }));
}

/** How long the "Refresh" button waits after a fetch (NewsData.io's free plan has a daily credit limit). */
export const NEWS_COOLDOWN_MIN = 30;

/** Minutes left before news may be fetched again; 0 means go ahead (also when nothing was ever fetched). */
export function newsRefreshWait(lastFetchedAt: Date | null, nowAt: Date, cooldownMin = NEWS_COOLDOWN_MIN): number {
  if (!lastFetchedAt) return 0;
  const passedMin = (nowAt.getTime() - lastFetchedAt.getTime()) / 60_000;
  return Math.max(0, Math.ceil(cooldownMin - passedMin));
}
