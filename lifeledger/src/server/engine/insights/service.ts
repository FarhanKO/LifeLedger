// Insights Engine (shared, Layer 3). Reads the modules' public services and turns their numbers into:
// Safe to Spend, "Things to Know" and three ranked suggestions (feedback changes the ranking).
// All figures come from backend rules; explanations are template text labelled Educational (no AI here).
import { ApiError } from "@/server/core/http";
import { formatBDT, toPaisa, toTaka } from "@/server/core/money";
import { addDays, daysBetween, daysInMonth, dhakaClock, dhakaDay, fmtDay, monthKey, monthRange, today } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import { fetchLatestNews, newsMode } from "@/server/infra/news";
import * as alerts from "@/server/modules/alerts/service";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as cashflow from "@/server/modules/cashflow/service";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as goals from "@/server/modules/goals/service";
import * as ml from "@/server/modules/ml/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tax from "@/server/modules/tax/service";
import * as tracker from "@/server/modules/tracker/service";
import { seriesFacts, seriesStats, type Facts, type Series } from "./explain-rules";
import { billJump, freshNews, newsInterests, newsIsStale, newsRefreshWait, newsTopic, rank, rankNews, safeToSpend as safeToSpendRule, weight, type Candidate } from "./rules";

const NOT_INCOME = ["Money borrowed", "IOU repaid to me", "Festival bonus"];

// ── Safe to Spend ──

export async function safeToSpend(userId: string) {
  const t = today();
  const month = monthKey(t);
  const { start } = monthRange(month);
  const tomorrow = addDays(t, 1);
  const [incomeReceived, spent, upcoming, b, payday] = await Promise.all([
    tracker.totalBetween(userId, "INCOME", start, tomorrow, { exclude: NOT_INCOME }),
    tracker.totalBetween(userId, "EXPENSE", start, tomorrow),
    bills.upcoming(userId, 31),
    budget.getBudget(userId, month).catch(() => null),
    tracker.nextIncomeDate(userId),
  ]);
  const lines = b ? b.groups.flatMap((g) => g.lines) : [];
  const left = (l: { planned: number; spent: number }) => Math.max(0, l.planned - l.spent);
  // Savings and goal contributions still to make this month (a locked DPS is already a bill).
  const savingsLeft = toPaisa(lines.filter((l) => (l.groupNo === 3 && !l.locked) || l.groupNo === 5).reduce((a, l) => a + left(l), 0).toFixed(2));
  // Essentials (groceries, transport…) still to buy, for the days until payday.
  const daysToPayday = Math.max(1, daysBetween(t, payday));
  const daysLeftInMonth = Math.max(1, daysInMonth(start.getUTCFullYear(), start.getUTCMonth()) - t.getUTCDate() + 1);
  const essentialsMonth = toPaisa(lines.filter((l) => l.groupNo === 2).reduce((a, l) => a + left(l), 0).toFixed(2));
  const essentialsLeft = (essentialsMonth * BigInt(Math.min(daysToPayday, daysLeftInMonth))) / BigInt(daysLeftInMonth);
  const billsBeforePayday = toPaisa(upcoming.dueBeforeNextIncome.total.toFixed(2));

  const s = safeToSpendRule({ incomeReceived, spent, billsBeforePayday, savingsLeft, essentialsLeft, daysToPayday });
  return {
    amount: toTaka(s.amount), amountText: formatBDT(s.amount), perDayText: formatBDT(s.perDay), short: toTaka(s.short), shortText: formatBDT(s.short),
    paydayLabel: fmtDay(payday), daysToPayday,
    parts: [
      { label: "Income received this month", text: formatBDT(incomeReceived), sign: "+" },
      { label: "Already spent", text: formatBDT(spent), sign: "−" },
      { label: `Bills before ${fmtDay(payday)}`, text: formatBDT(billsBeforePayday), sign: "−" },
      { label: "Savings & goals still to set aside", text: formatBDT(savingsLeft), sign: "−" },
      { label: "Essentials until payday", text: formatBDT(essentialsLeft), sign: "−" },
    ],
    text: s.amount > 0n
      ? `You can spend ${formatBDT(s.amount)} (about ${formatBDT(s.perDay)} a day) until ${fmtDay(payday)} without touching bills, savings or essentials.`
      : `Nothing is safe to spend until ${fmtDay(payday)}: bills, savings and essentials need ${formatBDT(s.short)} more than this month's income left. Avoid non-essential spending.`,
  };
}

// ── Things to Know ──

/** Bills whose latest payment is more than 25% above the three before it. */
async function billJumps(userId: string) {
  const out: { title: string; text: string }[] = [];
  for (const b of await bills.listBills(userId)) {
    const pays = (await bills.paymentsOf(userId, b.id)).slice(-4);
    if (pays.length < 2) continue;
    const latest = pays.at(-1)!;
    const jump = billJump(b.name, latest.amount, pays.slice(0, -1).map((p) => p.amount));
    if (jump) out.push({ title: `${b.shortName} bill is up ${jump.pct}%`, text: jump.text });
  }
  return out;
}

export async function thingsToKnow(userId: string) {
  const [open, jumps, debtSum, deadline, pattern, model] = await Promise.all([
    alerts.openAlerts(userId), billJumps(userId), debt.summary(userId), tax.deadlineInfo(userId).catch(() => null), cashflow.patterns(userId).catch(() => null),
    ml.insight(userId).catch(() => null),
  ]);
  const items: { key: string; tone: string; title: string; text: string; link: string | null; linkLabel: string | null }[] = [];
  for (const a of open.filter((x) => x.severity !== "INFO").slice(0, 2)) items.push({ key: `alert-${a.id}`, tone: a.severity === "CRITICAL" ? "red" : "amber", title: a.title, text: a.body, link: a.link, linkLabel: a.linkLabel });
  for (const j of jumps.slice(0, 1)) items.push({ key: `bill-${j.title}`, tone: "amber", title: j.title, text: j.text, link: "/bills", linkLabel: "See bills" });
  for (const l of debtSum.overdueLoans.slice(0, 1)) items.push({ key: `iou-${l.id}`, tone: "amber", title: `${l.name} owes you ${l.outstandingText}`, text: `It is ${l.label}. Send a polite reminder from the Dhar-Dena ledger.`, link: "/debts", linkLabel: "Send a reminder" });
  const p = pattern?.items.find((i) => i.key !== "calm");
  if (p) items.push({ key: `pattern-${p.key}`, tone: p.tone, title: p.title, text: p.text, link: "/dashboard#patterns", linkLabel: "See patterns" });
  // The overspend-risk model (machine learning): only when it is more likely than not.
  if (model?.ready && model.risk.pct >= 50) {
    items.push({ key: "ml-risk", tone: "red", title: `${model.risk.pct}% chance you spend more than you earn in ${model.thisMonth.label}`, text: `The overspend model expects about ${model.thisMonth.amountText} of spending. ${model.risk.drivers[0] ? `Biggest reason: ${model.risk.drivers[0].label.toLowerCase()} ${model.risk.drivers[0].text}.` : ""}`, link: "/dashboard#forecast", linkLabel: "See the forecast" });
  }
  if (deadline && deadline.needed > 0 && deadline.daysLeft <= 240) items.push({ key: "tax", tone: "blue", title: `${deadline.daysLeft} days to invest for your tax rebate`, text: `Invest ${deadline.neededText} by ${deadline.label} to save ${deadline.extraRebateText} in tax.`, link: "/tax", linkLabel: "Plan it" });
  return items.slice(0, 5);
}

// ── News & reads (NewsData.io) ──

/** Fetch today's news (live or mock), tag each article's topic, save new ones and keep the newest 50. */
export async function refreshNews() {
  const articles = await fetchLatestNews();
  for (const a of articles) {
    // fetchedAt uses the real clock (not SIM_TIME): it drives the refresh cooldown, and the API quota is real.
    const data = { ...a, topic: newsTopic(a.title, a.description), fetchedAt: new Date() };
    await prisma.newsArticle.upsert({ where: { articleId: a.articleId }, create: data, update: data });
  }
  const keep = await prisma.newsArticle.findMany({ orderBy: { publishedAt: "desc" }, take: 50, select: { id: true } });
  const removed = await prisma.newsArticle.deleteMany({ where: { id: { notIn: keep.map((k) => k.id) } } });
  return { mode: newsMode(), fetched: articles.length, removed: removed.count };
}

/** Gathers the facts newsInterests (rules.ts) needs from the user's own records. */
async function userNewsInterests(userId: string) {
  const [plan, debts, remittances, deadline, goalList, wallets, month] = await Promise.all([
    onboarding.planningInputs(userId), debt.openDebts(userId), prisma.remittance.count({ where: { userId } }),
    tax.deadlineInfo(userId).catch(() => null), goals.progress(userId), tracker.listWallets(userId), tracker.monthSummary(userId),
  ]);
  // Most important unfinished goal: priority 1 (high) first.
  const goal = goalList.filter((g) => g.saved < g.target).sort((a, b) => a.priority - b.priority)[0];
  return newsInterests({
    incomeType: plan?.incomeType ?? null,
    loanName: debts[0]?.name ?? null,
    receivesRemittance: remittances > 0,
    taxRoomLeft: Boolean(deadline && deadline.needed > 0),
    goalName: goal?.name ?? null,
    mobileWallets: wallets.wallets.filter((w) => w.type === "MOBILE").map((w) => w.name),
    hasBank: wallets.wallets.some((w) => w.type === "BANK"),
    overspending: month.surplus < 0,
  });
}

/**
 * The user's personalised news list: articles from the last few days only (freshNews), their own topics first.
 * The daily cron (/api/cron/news, 05:00 Dhaka) fetches new articles. If it has not run for 24 hours (for example
 * on a local machine, where there is no cron), the first dashboard visit fetches instead.
 * If NewsData.io fails, the page still shows what is saved.
 */
export async function newsFor(userId: string, limit = 4) {
  const last = (await prisma.newsArticle.aggregate({ _max: { fetchedAt: true } }))._max.fetchedAt;
  if (newsIsStale(last, new Date())) await refreshNews().catch((err) => console.error("News refresh failed", err));
  const [articles, interests] = await Promise.all([
    prisma.newsArticle.findMany({ orderBy: { publishedAt: "desc" }, take: 30 }), userNewsInterests(userId),
  ]);
  return rankNews(freshNews(articles), interests, limit).map((a) => ({
    id: a.id, title: a.title, description: a.description, link: a.link, source: a.source, topic: a.topic, why: a.why,
    imageUrl: a.imageUrl, publishedLabel: fmtDay(dhakaDay(a.publishedAt)),
  }));
}

/** When the news was last fetched (Dhaka time) and how many minutes until "Refresh" may fetch again. */
export async function newsStatus() {
  const last = (await prisma.newsArticle.aggregate({ _max: { fetchedAt: true } }))._max.fetchedAt;
  return {
    mode: newsMode(),
    updatedLabel: last ? `${fmtDay(dhakaDay(last))}, ${dhakaClock(last)}` : null,
    waitMinutes: newsRefreshWait(last, new Date()),
  };
}

/** The dashboard's "Refresh" button: fetch now, unless the last fetch was less than 30 minutes ago. */
export async function refreshNewsNow() {
  const { waitMinutes } = await newsStatus();
  if (waitMinutes > 0) throw new ApiError(429, `The news was updated a few minutes ago. Try again in ${waitMinutes} min.`);
  return refreshNews();
}

// ── Suggestions ──

async function weights(userId: string) {
  const rows = await prisma.insightFeedback.findMany({ where: { userId }, select: { kind: true, response: true } });
  const kinds = [...new Set(rows.map((r) => r.kind))];
  return Object.fromEntries(kinds.map((k) => [k, weight(rows.filter((r) => r.kind === k).map((r) => r.response))]));
}

/** Every suggestion the rules can make right now (each with its impact in ৳ and an urgency 1–3). */
async function candidates(userId: string): Promise<Candidate[]> {
  const list: Candidate[] = [];
  const [debts, fund, gap, goalList, deadline, pattern, wallets, upcoming, plan, model] = await Promise.all([
    debt.openDebts(userId), emergency.overview(userId).catch(() => null), emergency.gap(userId).catch(() => null), goals.list(userId).catch(() => null),
    tax.deadlineInfo(userId).catch(() => null), cashflow.patterns(userId).catch(() => null), tracker.walletTotal(userId), bills.upcoming(userId, 31), onboarding.planningInputs(userId),
    ml.insight(userId).catch(() => null),
  ]);

  const top = [...debts].sort((a, b) => b.rateBps - a.rateBps)[0];
  if (top && top.rateBps >= 1000) {
    const s = await debt.strategies(userId, 2000);
    if (s.effect && s.effect.interestSaved > 0) {
      list.push({ key: `PAY_EXTRA|${top.id}`, kind: "PAY_EXTRA", title: `Pay ৳2,000 extra on your ${top.name}`, detail: s.effect.text, impact: toPaisa(s.effect.interestSaved.toFixed(2)), urgency: top.rateBps >= 1500 ? 3 : 2, link: "/debts", linkLabel: "See the plan" });
    }
  }
  // Overspending: the biggest category spike (amount above its average), else weekend overspending (a month of it).
  const spike = pattern?.spikes[0];
  if (spike) {
    list.push({ key: `TRIM|${spike.category}`, kind: "TRIM", title: `Trim ${spike.category} back to ${formatBDT(spike.avg)}`, detail: `${formatBDT(spike.now)} so far this month — ${spike.abovePct}% above your 3-month average.`, impact: spike.now - spike.avg, urgency: 3, link: "/budget", linkLabel: "Adjust the budget" });
  } else if (pattern?.weekend?.flagged) {
    list.push({ key: "TRIM|weekend", kind: "TRIM", title: "Set a weekend spending cap", detail: `Fridays and Saturdays cost ${pattern.weekend.ratio}× a weekday (${pattern.weekend.weekendAvgText} vs ${pattern.weekend.weekdayAvgText}).`, impact: pattern.weekendExtraMonthly, urgency: 2, link: "/budget", linkLabel: "Adjust the budget" });
  }
  if (gap && gap.gap > 0n && fund) {
    const rules = await tracker.listRecurring(userId);
    const hasAuto = rules.some((r) => r.active && r.category.name === emergency.FUND_CATEGORY);
    if (!hasAuto) list.push({ key: "AUTO_SAVE|fund", kind: "AUTO_SAVE", title: `Auto-save ${fund.monthlyNeededText} a month to your emergency fund`, detail: `Your fund is ${fund.savedPercent}% of the ${fund.targetText} target; this closes the gap by ${fund.readyBy}.`, impact: gap.monthlyNeeded, urgency: fund.savedPercent < 50 ? 3 : 2, link: "/emergency-fund", linkLabel: "Set it up" });
  }
  const atRisk = goalList?.goals.find((g) => g.status.key === "AT_RISK");
  if (atRisk) list.push({ key: `GOAL_CATCH_UP|${atRisk.id}`, kind: "GOAL_CATCH_UP", title: `Get ${atRisk.name} back on track`, detail: `It needs ${atRisk.requiredText} a month but gets ${atRisk.allocatedText}. ${atRisk.options[0]?.text ?? ""}`, impact: toPaisa((atRisk.required - atRisk.allocated).toFixed(2)), urgency: 2, link: "/goals", linkLabel: "See options" });
  if (deadline && deadline.needed > 0) list.push({ key: "TAX|rebate", kind: "TAX", title: `Invest for your tax rebate before ${deadline.label.split(", ")[1] ?? deadline.label}`, detail: `${deadline.neededText} more in DPS or Sanchayapatra saves ${deadline.extraRebateText} in tax.`, impact: toPaisa(deadline.extraRebateText), urgency: deadline.daysLeft < 60 ? 3 : 1, link: "/tax", linkLabel: "What to invest" });
  // Idle money: wallets beyond bills due and a month of essentials could earn interest in an FDR (~9%).
  const idle = wallets.total - toPaisa(upcoming.total.toFixed(2)) - (plan?.essentials ?? 0n);
  if (idle > toPaisa(20000)) list.push({ key: "FDR|idle", kind: "FDR", title: `Move ${formatBDT(idle)} of idle cash into an FDR`, detail: `It sits in your wallets beyond bills and a month of essentials; at ~9% it would earn about ${formatBDT((idle * 9n) / 100n)} a year.`, impact: (idle * 9n) / 100n, urgency: 1, link: "/tax#where", linkLabel: "Where to invest" });
  // Households like you (k-nearest neighbours): wants take 5+ points more of income than in similar households.
  if (model?.ready && model.peers.wantsGap >= 5) {
    const wants = model.peers.compare.find((c) => c.key === "discretionary")!;
    list.push({ key: "PEER|wants", kind: "PEER", title: `Bring wants closer to similar households`, detail: `Wants take ${wants.you}% of your income; in the ${model.peers.count} households most like yours they take ${wants.peers}%. Closing half the gap frees ${formatBDT(toPaisa(model.peers.wantsHalfGap))} a month.`, impact: toPaisa(model.peers.wantsHalfGap), urgency: 1, link: "/budget", linkLabel: "Adjust the budget" });
  }
  return list;
}

/** The three best suggestions after feedback weighting (dismissed ones stay hidden for 30 days). */
export async function suggestions(userId: string) {
  const since = addDays(today(), -30);
  const [all, w, dismissed] = await Promise.all([
    candidates(userId), weights(userId),
    prisma.insightFeedback.findMany({ where: { userId, response: "DISMISSED", createdAt: { gte: since } }, select: { key: true } }),
  ]);
  const hidden = new Set(dismissed.map((d) => d.key));
  return rank(all.filter((c) => !hidden.has(c.key)), w).map((c) => ({
    key: c.key, kind: c.kind, title: c.title, detail: c.detail, impactText: formatBDT(c.impact), urgency: c.urgency, link: c.link, linkLabel: c.linkLabel,
    weight: w[c.kind] ?? 1,
  }));
}

/** 👍 / 👎 / "Why?" on a suggestion. Accepts raise that kind's weight, dismissals lower it. */
export async function feedback(userId: string, key: string, response: "ACCEPTED" | "DISMISSED" | "QUESTIONED") {
  const kind = key.split("|")[0];
  if (!kind) throw new ApiError(400, "Unknown suggestion");
  await prisma.insightFeedback.create({ data: { userId, key, kind, response } });
  return { key, response, weight: weight((await prisma.insightFeedback.findMany({ where: { userId, kind }, select: { response: true } })).map((r) => r.response)) };
}

const EXPLAIN: Record<string, string> = {
  PAY_EXTRA: "Interest is charged on the balance every month. Paying extra lowers the balance sooner, so every later month charges less interest — that is where the saving comes from. Highest-rate debt first saves the most (Avalanche).",
  TRIM: "This compares this month's spending in a category with your own three-month average. A cap for that category in the budget keeps the extra in your pocket.",
  AUTO_SAVE: "An automatic monthly transfer moves the money before it can be spent. The amount is the gap to your emergency-fund target spread over 12 months.",
  GOAL_CATCH_UP: "Each goal needs (target − saved) ÷ months left every month. The priority waterfall gives your savings to the emergency fund and higher-priority goals first, so lower ones can fall behind.",
  TAX: "Bangladesh gives a tax rebate on eligible investments (DPS, Sanchayapatra, bonds): the lowest of 3% of taxable income, 15% of what you invest, or ৳10 lakh. It must be invested by 30 June.",
  PEER: "A k-nearest-neighbours search finds the 40 households in LifeLedger's 1,200-household dataset that are most like yours (income, household size, area and type of income) and compares what share of income each spends on needs, wants and loans.",
  FDR: "Money above your bills and a month of essentials is not needed soon. In a fixed deposit it earns interest instead of losing value to inflation.",
};

/** "Explain this": plain-language template text for a suggestion kind (labelled Educational in the UI). */
export function explain(kind: string) {
  return { label: "Educational", text: EXPLAIN[kind] ?? "This suggestion comes from LifeLedger's own rules using your numbers.", source: "Template text — no AI computed any number." };
}

// ── "Explain this": the facts behind one dashboard item (used by ai/explain.ts) ──

export type ExplainSubject = "safe" | "thing" | "suggestion" | "forecast";

/** Six complete months plus this month, for spending, income or one spending category. */
async function monthlySeries(userId: string, what: "Spending" | "Income" | { category: string }): Promise<Series> {
  const rows = await cashflow.monthlyHistory(userId, 7, typeof what === "string" ? undefined : what.category);
  if (what === "Income") {
    // Income arrives in lumps (salary, client payments), so it is compared but never projected.
    return { label: "Income", project: false, months: rows.map((r) => ({ label: r.label, value: r.income, toDate: r.incomeToDate })) };
  }
  return { label: typeof what === "string" ? what : what.category, project: true, months: rows.map((r) => ({ label: r.label, value: r.spent, toDate: r.spentToDate })) };
}

/** "See the plan" + "/debts" → "See the plan on the Debts page." */
const PAGES: Record<string, string> = { "/budget": "Budget", "/debts": "Debts", "/tax": "Tax", "/goals": "Goals", "/emergency-fund": "Emergency fund", "/bills": "Bills", "/dashboard": "Dashboard", "/alerts": "Alerts" };
function nextStepText(label: string | null, link: string | null) {
  if (!label || !link) return "No action is needed right now.";
  return `${label} on the ${PAGES[link.split(/[?#]/)[0]] ?? "LifeLedger"} page.`;
}

/** Which history matters for each suggestion kind (spending is always included). */
const INCOME_KINDS = ["AUTO_SAVE", "GOAL_CATCH_UP", "TAX", "FDR"];

/**
 * The masked facts for one dashboard item: the rule's own result, how the rule works, and a history analysis
 * of the months that matter to it. Names (e.g. who owes you) are left out. Throws 404 if the item is gone.
 */
export async function explainFacts(userId: string, subject: ExplainSubject, key: string): Promise<Facts> {
  let topic: string, result: string, howItWorks: string, nextStep: string;
  let category: string | null = null;
  let withIncome = subject === "safe";
  let drivers: string[] = [];
  // What the ML models found, as sentences (each model input and how much it moved the result).
  const modelDrivers = async (what: "forecast" | "risk" | "peers") => {
    const m = await ml.insight(userId);
    if (!m.ready) return { m, lines: [] };
    if (what === "forecast") return { m, lines: [...m.thisMonth.drivers.map((d) => `${d.label}: ${d.changeText} for ${m.thisMonth.label}.`), m.peers.text] };
    if (what === "risk") return { m, lines: m.risk.drivers.map((d) => `${d.label} ${d.text}.`) };
    return { m, lines: m.peers.compare.map((c) => `${c.label}: you ${c.you}% of income, similar households ${c.peers}%.`) };
  };

  if (subject === "forecast") {
    const { m, lines } = await modelDrivers("forecast");
    if (!m.ready) throw new ApiError(404, m.reason);
    topic = "Spending forecast and overspend risk (machine learning)";
    result = `${m.forecastText} ${m.risk.text}`;
    howItWorks = `A ridge regression predicts each month's spending as a change from your 3-month average, and a logistic regression estimates the chance of spending more than you earn. ${m.model.text}`;
    drivers = [...lines, ...(await modelDrivers("risk")).lines];
    nextStep = "Compare the forecast with your plan on the Budget page.";
  } else if (subject === "safe") {
    const s = await safeToSpend(userId);
    topic = `Safe to spend until ${s.paydayLabel}`;
    result = s.text;
    howItWorks = `Safe to Spend starts from the income received this month and takes away what is already spent, the bills due before payday, the savings and goal money still to set aside, and the essentials you will need until payday: ${s.parts.map((p) => `${p.label} ${p.sign} ${p.text}`).join(", ")}.`;
    nextStep = s.amount > 0 ? `Keep day-to-day spending under about ${s.perDayText} a day until ${s.paydayLabel}.` : "Hold off non-essential spending until payday and check which bills can wait.";
  } else if (subject === "suggestion") {
    const c = (await candidates(userId)).find((x) => x.key === key);
    if (!c) throw new ApiError(404, "This suggestion is no longer shown");
    topic = c.title;
    result = c.detail;
    howItWorks = EXPLAIN[c.kind] ?? "This suggestion comes from LifeLedger's own rules using your numbers.";
    nextStep = nextStepText(c.linkLabel, c.link);
    if (c.kind === "TRIM" && key !== "TRIM|weekend") category = key.split("|")[1];
    if (c.kind === "PEER") drivers = (await modelDrivers("peers")).lines;
    withIncome = INCOME_KINDS.includes(c.kind);
  } else {
    const item = (await thingsToKnow(userId)).find((x) => x.key === key);
    if (!item) throw new ApiError(404, "This item is no longer shown");
    // "Arif owes you ৳2,000" → no name leaves LifeLedger.
    topic = key.startsWith("iou-") ? "Money you lent is overdue" : item.title;
    result = item.text;
    howItWorks = key.startsWith("alert-") ? "Risk alerts come from LifeLedger's daily scan of your bills, wallets, budget and debts."
      : key.startsWith("bill-") ? "A bill is flagged when its latest payment is more than 25% above the average of the payments before it."
      : key.startsWith("iou-") ? "The Dhar-Dena ledger marks money you lent as overdue once its promised return date has passed."
      : key === "tax" ? EXPLAIN.TAX
      : key === "ml-risk" ? "A logistic regression trained on 1,200 Bangladeshi households' monthly budgets estimates the chance that a month's spending ends above its income, from your last six months."
      : "Patterns compare this month's spending with your own three-month averages and your weekday habits.";
    nextStep = nextStepText(item.linkLabel, item.link);
    if (key.startsWith("pattern-spike-")) category = key.slice("pattern-spike-".length);
    withIncome = key === "tax" || key === "ml-risk";
    if (key === "ml-risk") drivers = (await modelDrivers("risk")).lines;
  }

  const t = today();
  const dim = daysInMonth(t.getUTCFullYear(), t.getUTCMonth());
  // The most specific history first: the category, then total spending, then income.
  const list = await Promise.all([category ? monthlySeries(userId, { category }) : null, monthlySeries(userId, "Spending"), withIncome ? monthlySeries(userId, "Income") : null]);
  const history = list
    .filter((s): s is Series => s !== null)
    .map((s) => ({ s, st: seriesStats(s, t.getUTCDate(), dim) }))
    .filter((x): x is { s: Series; st: NonNullable<ReturnType<typeof seriesStats>> } => x.st !== null)
    .map(({ s, st }) => seriesFacts(s, st, t.getUTCDate()));
  return { topic, result, howItWorks, drivers, history, nextStep };
}

/** Everything the dashboard's insight cards need, in one call. */
export async function dashboard(userId: string) {
  const [safe, things, sugg] = await Promise.all([safeToSpend(userId), thingsToKnow(userId), suggestions(userId)]);
  return { safeToSpend: safe, thingsToKnow: things, suggestions: sugg };
}

// ── The read-only snapshot the AI assistant is allowed to see ──

/**
 * A masked summary of the user's money for the AI: rounded figures and labels only — no names, phone numbers,
 * account numbers or contact names. The AI reads it; it never computes or changes any number.
 */
export async function snapshot(userId: string) {
  const t = today();
  const month = monthKey(t);
  const [summary, plan, fund, score, debts, goalList, safe, upcoming, health, spending, model] = await Promise.all([
    tracker.monthSummary(userId), onboarding.planningInputs(userId), emergency.overview(userId).catch(() => null), emergency.score(userId).catch(() => null),
    debt.summary(userId), goals.list(userId).catch(() => null), safeToSpend(userId), bills.upcoming(userId, 14), cashflow.health(userId).catch(() => null),
    tracker.spendingByCategory(userId, monthRange(month).start, addDays(t, 1)),
    ml.insight(userId).catch(() => null),
  ]);
  const topSpending = Object.entries(spending).sort((a, b) => Number(b[1] - a[1])).slice(0, 6).map(([c, v]) => `${c} ${formatBDT(v)}`);
  return {
    today: fmtDay(t),
    lifeStage: plan?.lifeStage ?? "Unknown",
    month: { income: summary.incomeText, spent: summary.spentText, surplus: summary.surplusText, topSpending },
    safeToSpend: safe.text,
    safeBaseline: plan ? formatBDT(plan.safeBaseline) : null,
    essentials: plan ? formatBDT(plan.essentials) : null,
    walletsTotal: summary.wallets.totalText,
    emergencyFund: fund ? `${fund.savedText} of ${fund.targetText} (${fund.savedPercent}%), ${fund.monthlyNeededText} a month closes the gap by ${fund.readyBy}` : null,
    resilience: score ? `${score.score} (${score.band.name})` : null,
    debts: debts.debts.map((d) => `${d.name}: ${d.balanceText} left at ${d.rateText}`),
    debtToIncome: `${debts.dti}% (${debts.dtiBand.label})`,
    iou: `Others owe the user ${debts.iou.owedToMeText}; the user owes ${debts.iou.iOweText}`,
    goals: goalList?.goals.map((g) => `${g.name}: ${g.savedText} of ${g.targetText} by ${g.targetLabel}, needs ${g.requiredText}/month, ${g.status.label}`) ?? [],
    billsNext14Days: upcoming.items.map((i) => `${i.name} ${i.amountText} on ${i.dueOn}`),
    health: health?.indicators.map((i) => `${i.label} ${i.valueText} (target ${i.target})`) ?? [],
    mlForecast: model?.ready ? `${model.forecastText} ${model.risk.text} ${model.peers.text}` : null,
  };
}

export type Snapshot = Awaited<ReturnType<typeof snapshot>>;
