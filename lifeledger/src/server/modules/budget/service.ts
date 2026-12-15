// Member 2 · Nafis — Personalized Budget & Festival Planner, Overspend Rebalancer, Festival Shield.
// The plan comes from the assessment (onboarding) + the last three months of real spending (tracker);
// "spent" is never typed in: budget-versus-actual reads the month's tracker transactions.
import type { Budget, BudgetLine, Festival } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { ceilTo, formatBDT, percent, sumPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addDays, addMonths, daysBetween, daysInMonth, dhakaDay, fmtDay, fmtMonth, monthKey, monthRange, now, parseYmd, today, ymd } from "@/server/core/time";
import { emit } from "@/server/infra/events";
import { prisma } from "@/server/infra/db";
import * as bills from "@/server/modules/bills/service";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import {
  canTopUp, catchUp, dailyAllowance, envelopes, festivalPlan, flowStep, generatePlan, GROUPS, lineState, monthlyAverage, rebalance as rebalanceRule,
  saveNow, type FlowStep,
  safeBaseline, setAside, spread, surplusSplit, tk, totals, tradeOff as tradeOffRule, typicalFestivalCost, withActuals, type Share, type Template,
} from "./rules";

const FESTIVAL_BONUS = "Festival bonus"; // tracker income category that lands in the festival vault
const FESTIVAL_VAULT = "Festival vault"; // tracker category for topping the vault up from regular money
const BASICS = ["Rent", "Utilities", "Groceries"]; // what the hangover guardrail locks
const include = { lines: { orderBy: { sortOrder: "asc" as const } } };
const monthName = (month: string) => fmtMonth(monthRange(month).start).split(" ")[0];

type BudgetWithLines = Budget & { lines: BudgetLine[] };

/** The emergency-fund line (group 3 can also hold a DPS or a catch-up). */
const efLine = (lines: BudgetLine[]) => lines.find((l) => l.groupNo === 3 && l.kind === "PLAN" && l.categoryName === emergency.FUND_CATEGORY);

function daysLeftIn(month: string) {
  const { start, end } = monthRange(month);
  const t = today();
  if (t < start) return daysInMonth(start.getUTCFullYear(), start.getUTCMonth());
  return Math.max(0, daysBetween(t, end) - 1);
}

async function find(userId: string, month: string) {
  const b = await prisma.budget.findUnique({ where: { userId_month: { userId, month } }, include });
  if (!b) throw notFound(`Budget for ${month}`);
  return b;
}

/** The month's real spending per category, put on the plan's lines (festival-vault top-ups are savings, not spending). */
async function live(userId: string, b: BudgetWithLines) {
  const { start, end } = monthRange(b.month);
  const spent = await tracker.spendingByCategory(userId, start, end);
  delete spent[FESTIVAL_VAULT];
  const { lines, unplanned } = withActuals(b.lines, spent);
  return { lines, unplanned, unplannedTotal: sumPaisa(unplanned.map((u) => u.amount)) };
}

/** Regular income received this month (festival bonuses are ring-fenced in the vault, so they don't count). */
async function incomeReceived(userId: string, month: string) {
  const { start, end } = monthRange(month);
  return tracker.totalBetween(userId, "INCOME", start, end, { exclude: [FESTIVAL_BONUS] });
}

// ── Reading the budget ──

export async function getBudget(userId: string, month: string) {
  const b = await find(userId, month);
  const { lines, unplanned, unplannedTotal } = await live(userId, b);
  const t = totals(lines, unplannedTotal);
  const daysLeft = daysLeftIn(month);
  const received = await incomeReceived(userId, month);
  const extra = received - b.expectedIncome - b.surplusApplied;
  const catchUps = await listCatchUps(userId);
  // Needs and contracts: fixed obligations, essentials, debt and locked savings contracts (a DPS).
  const needs = sumPaisa(b.lines.filter((l) => [1, 2, 4].includes(l.groupNo) || (l.groupNo === 3 && l.locked)).map((l) => l.planned));
  const stored = new Map(b.lines.map((x) => [x.id, x])); // id → stored line (icon, note), one lookup per line
  const lineDto = (l: (typeof lines)[number]) => ({
    id: l.id, groupNo: l.groupNo, name: l.name, icon: stored.get(l.id)!.icon, kind: l.kind, categoryName: l.categoryName,
    locked: l.locked, note: stored.get(l.id)!.note,
    planned: toTaka(l.planned), plannedText: formatBDT(l.planned), spent: toTaka(l.spent), spentText: formatBDT(l.spent),
    percent: l.planned > 0n ? Math.round((Number(l.spent) / Number(l.planned)) * 100) : l.spent > 0n ? 100 : 0, state: lineState(l),
  });
  return {
    month: b.month, monthLabel: fmtMonth(monthRange(b.month).start), template: b.template, maxCutPct: b.maxCutPct,
    safeBaseline: toTaka(b.safeBaseline), safeBaselineText: formatBDT(b.safeBaseline),
    expectedIncome: toTaka(b.expectedIncome), expectedIncomeText: formatBDT(b.expectedIncome),
    incomeNote: b.expectedIncome > b.safeBaseline ? `Safe baseline ${formatBDT(b.safeBaseline)} + ${formatBDT(b.expectedIncome - b.safeBaseline)} extra` : `Safe baseline ${formatBDT(b.safeBaseline)}`,
    received: toTaka(received), receivedText: formatBDT(received),
    baselineNote: needs > b.safeBaseline
      ? `Needs and contracts (${formatBDT(needs)}) are above your ${formatBDT(b.safeBaseline)} safe baseline, so ${formatBDT(needs - b.safeBaseline)} of your typical extra income covers them first.`
      : null,
    planned: toTaka(t.planned), plannedText: formatBDT(t.planned),
    left: toTaka(b.expectedIncome - t.planned), leftText: formatBDT(b.expectedIncome - t.planned),
    spent: toTaka(t.spent), spentText: formatBDT(t.spent), spentPercent: t.spentPercent,
    over: toTaka(t.over), overText: formatBDT(t.over),
    daysLeft,
    dailyAllowanceText: formatBDT(dailyAllowance(lines, daysLeft)),
    prevDailyAllowanceText: b.prevDailyAllowance !== null ? formatBDT(b.prevDailyAllowance) : null,
    rebalancedAt: b.rebalancedAt,
    groups: Object.entries(GROUPS)
      .map(([no, name]) => ({ no: Number(no), name, lines: lines.filter((l) => l.groupNo === Number(no)).map(lineDto) }))
      .filter((g) => g.lines.length),
    unplanned: unplanned.map((u) => ({ category: u.category, amount: toTaka(u.amount), amountText: formatBDT(u.amount) })),
    unplannedText: formatBDT(unplannedTotal),
    surplus: extra > 0n ? await surplusPreview(userId, b, extra) : null,
    catchUps,
  };
}

const STEPS: { key: FlowStep; title: string; verb: string }[] = [
  { key: "save", title: "Pay yourself first", verb: "moved" },
  { key: "must", title: "Pay what must be paid", verb: "paid" },
  { key: "envelope", title: "Live on weekly envelopes", verb: "spent" },
];

/**
 * The month's plan as 3 steps: (1) pay yourself first — savings and goals leave on payday, (2) pay what must be
 * paid — rent, bills, EMIs, (3) the rest goes into 4 weekly envelopes. Nothing new is stored: the steps are the
 * plan's own lines, and "done" / envelope spending is read from the month's transactions.
 */
export async function moneyFlow(userId: string, month: string) {
  const b = await find(userId, month);
  const { lines } = await live(userId, b);
  const { start, end } = monthRange(month);
  const days = daysBetween(start, end);
  const t = today();
  const todayDay = t < start ? 0 : t >= end ? 99 : daysBetween(start, t) + 1;
  const of = (key: FlowStep) => lines.filter((l) => flowStep(l) === key);
  const total = sumPaisa(lines.map((l) => l.planned));

  // Envelope spending = every expense on the envelope's days, except savings, must-pays and festival-vault top-ups.
  const skip = new Set<string>([FESTIVAL_VAULT, ...[...of("save"), ...of("must")].flatMap((l) => (l.categoryName ? [l.categoryName] : []))]);
  const weekSpent = await Promise.all(
    [1, 8, 15, 22].map(async (from, i) => {
      const spent = await tracker.spendingByCategory(userId, addDays(start, from - 1), i === 3 ? end : addDays(start, from + 6));
      return sumPaisa(Object.entries(spent).filter(([c]) => !skip.has(c)).map(([, v]) => v));
    }),
  );
  const envelopeTotal = sumPaisa(of("envelope").map((l) => l.planned));
  const env = envelopes(envelopeTotal, days, weekSpent, todayDay);

  const steps = STEPS.map((st, i) => {
    const ls = of(st.key);
    const planned = sumPaisa(ls.map((l) => l.planned));
    const done = st.key === "envelope" ? sumPaisa(weekSpent) : sumPaisa(ls.map((l) => (l.spent < l.planned ? l.spent : l.planned)));
    return {
      key: st.key, no: i + 1, title: st.title, plannedText: formatBDT(planned), share: percent(planned, total),
      doneText: `${formatBDT(done)} ${st.verb}`, donePercent: Math.min(100, percent(done, planned)), complete: planned > 0n && done >= planned,
      left: planned > done ? planned - done : 0n,
      lines: ls.map((l) => ({ name: l.name, plannedText: formatBDT(l.planned), done: st.key !== "envelope" && l.spent >= l.planned })),
    };
  });

  const [save, must] = steps;
  const wallets = await tracker.walletTotal(userId);
  const canSave = saveNow(save.left, wallets.total, must.left);
  const current = env.find((e) => e.state === "now");
  const unused = sumPaisa(env.filter((e) => e.state === "done").map((e) => e.left));
  const monthShort = fmtMonth(start).slice(0, 3);
  return {
    month, monthLabel: fmtMonth(start), totalText: formatBDT(total),
    steps: steps.map(({ left, ...st }) => ({ ...st, leftText: formatBDT(left) })),
    envelopes: env.map((e) => ({
      n: e.n, days: `${e.from}–${e.to} ${monthShort}`, state: e.state,
      plannedText: formatBDT(e.planned), spentText: formatBDT(e.spent), leftText: formatBDT(e.left), overText: e.over > 0n ? formatBDT(e.over) : null,
      fill: e.planned > 0n ? Math.max(0, 100 - percent(e.spent, e.planned)) : 0,
    })),
    current: current
      ? { n: current.n, days: `${current.from}–${current.to} ${monthShort}`, leftText: formatBDT(current.left), daysLeft: current.to - todayDay + 1,
          perDayText: formatBDT((current.left / BigInt(current.to - todayDay + 1) / 100n) * 100n), overText: current.over > 0n ? formatBDT(current.over) : null }
      : null,
    unusedText: unused > 0n ? formatBDT(unused) : null,
    saveNow: {
      amount: toTaka(canSave), amountText: formatBDT(canSave),
      // Saving held back because the wallets also have to cover the must-pays still due this month.
      heldText: save.left > canSave ? formatBDT(save.left - canSave) : null, mustLeftText: formatBDT(must.left),
    },
  };
}

/** What the surplus rule would do with extra income received above the plan. */
async function surplusPreview(userId: string, b: BudgetWithLines, extra: Paisa) {
  const ef = efLine(b.lines);
  const need = (await emergency.gap(userId).catch(() => ({ monthlyNeeded: 0n }))).monthlyNeeded;
  const s = surplusSplit(extra, ef ? need - ef.planned : need);
  return { extraText: formatBDT(extra), efText: formatBDT(s.ef), goalsText: formatBDT(s.goals), personalText: formatBDT(s.personal) };
}

export async function listBudgets(userId: string) {
  const rows = await prisma.budget.findMany({ where: { userId }, orderBy: { month: "desc" }, select: { month: true, template: true } });
  return rows.map((r) => ({ ...r, label: fmtMonth(monthRange(r.month).start) }));
}

export async function listTemplates() {
  return prisma.budgetTemplate.findMany({ orderBy: { lifeStage: "asc" } });
}

// ── Generating the plan ──

/** Template for a life stage ("Freelancer · Irregular income" → "Freelancer"). */
async function templateFor(name: string): Promise<Template> {
  const t = await prisma.budgetTemplate.findUnique({ where: { lifeStage: name } });
  if (t) return t;
  const any = await prisma.budgetTemplate.findFirst({ orderBy: { lifeStage: "asc" } });
  if (!any) throw new ApiError(500, "No budget templates — run the seed");
  return any;
}

/** Everything the generator needs, collected from the assessment, tracker, bills, emergency fund and festivals. */
async function planInputs(userId: string, month: string, templateName?: string) {
  const latest = await onboarding.latestAnswers(userId);
  if (!latest) throw new ApiError(400, "Finish the financial assessment first — the budget is built from it");
  const a = latest.answers;
  const irregular = a.income.type === "FREELANCE" || a.income.type === "BUSINESS";
  const { start } = monthRange(month);
  const thisMonth = monthRange(monthKey(today())).start;
  const monthStarts = (n: number) => Array.from({ length: n }, (_, k) => addMonths(thisMonth, k - n, 1)); // the n complete months before this one

  // Safe baseline: the lowest complete month of the last six (from the tracker), else the assessment's answer.
  const incomes = await Promise.all(monthStarts(6).map((m) => tracker.totalBetween(userId, "INCOME", m, addMonths(m, 1, 1), { exclude: [FESTIVAL_BONUS] })));
  const baseline = irregular ? safeBaseline(incomes, tk(a.income.lowestMonth)) : tk(a.income.typicalMonth);
  const expected = tk(a.income.typicalMonth) > baseline ? tk(a.income.typicalMonth) : baseline;

  // Seasonal costs (quarterly/yearly bills, big events) become monthly set-asides.
  const seasonal = await bills.seasonalCosts(userId, start);
  const seasonalCategories = new Set(seasonal.map((s) => s.categoryName).filter(Boolean));

  // Essentials from the last three months of real spending; the template's percentages if there is no history.
  const history = (await Promise.all(monthStarts(3).map((m) => tracker.spendingByCategory(userId, m, addMonths(m, 1, 1))))).filter((s) => Object.keys(s).length);
  const categories = await tracker.listCategories();
  const template = await templateFor(templateName ?? latest.lifeStage.split(" · ")[0]);
  const essentials = history.length
    ? categories
        .filter((c) => c.bucket === "ESSENTIALS" && !["Rent", "Family support"].includes(c.name) && !seasonalCategories.has(c.name))
        .map((c) => ({ name: c.name, icon: c.icon, categoryName: c.name, amount: monthlyAverage(history.map((h) => h[c.name] ?? 0n)), locked: c.name === "Utilities" }))
    : [
        { name: "Groceries", icon: "shopping-cart", categoryName: "Groceries", amount: ceilTo((baseline * BigInt(template.groceriesPct)) / 100n, 10_000n) },
        { name: "Transport", icon: "car", categoryName: "Transport", amount: ceilTo((baseline * BigInt(template.transportPct)) / 100n, 10_000n) },
        { name: "Utilities", icon: "wifi", categoryName: "Utilities", amount: tk(a.obligations.utilities), locked: true },
      ];

  const gap = await emergency.gap(userId).catch(() => ({ monthlyNeeded: 0n }));
  const catchUps = (await prisma.catchUpPlan.findMany({ where: { userId, status: "ACTIVE", fromMonth: { lt: month } } })).map((c) => ({
    name: `Catch-up · ${monthName(c.fromMonth)} overspend`, icon: "refresh", categoryName: null,
    amount: c.total - c.recovered < c.perMonth ? c.total - c.recovered : c.perMonth, note: `${formatBDT(c.recovered)} of ${formatBDT(c.total)} recovered`,
  }));
  // A festival last month → the hangover guardrail locks this month's basics.
  const prevMonth = monthRange(monthKey(addMonths(start, -1, 1)));
  const festival = await prisma.festival.findFirst({ where: { userId, date: { gte: prevMonth.start, lt: prevMonth.end } } });

  const fixed = [
    { name: "Rent", icon: "house", categoryName: "Rent", amount: tk(a.housing.type === "RENT" ? a.housing.rent : 0) },
    { name: a.household.parents > 0 ? "Parents' support" : "Family support", icon: "heart", categoryName: "Family support", amount: tk(a.household.monthlySupport) },
  ];
  // Monthly bills no other line covers are contracts too, planned in full in their natural group:
  // an essential (a course fee) → fixed obligations, a DPS → savings, a subscription → discretionary.
  const covered = new Set([...fixed, ...essentials].filter((x) => x.amount > 0n).map((x) => x.categoryName).concat("Loan EMI"));
  const savingsBills: typeof fixed = [];
  const funBills: typeof fixed = [];
  for (const b of await bills.monthlyBills(userId)) {
    if (covered.has(b.categoryName)) continue;
    const c = categories.find((x) => x.name === b.categoryName);
    const line = { name: b.name, icon: c?.icon ?? "receipt", categoryName: b.categoryName, amount: b.amount };
    if (c?.bucket === "ESSENTIALS") fixed.push(line);
    else if (c?.bucket === "SAVINGS" || c?.bucket === "GOALS") savingsBills.push(line);
    else funBills.push(line);
  }

  return {
    template,
    input: {
      template, safeBaseline: baseline, expectedIncome: expected,
      fixed,
      setAsides: seasonal.map((s) => ({ name: `${s.name} set-aside`, icon: "calendar", categoryName: null, amount: setAside(s.amount, s.months), note: s.note })),
      essentials,
      efNeed: gap.monthlyNeeded,
      catchUps,
      debts: a.debts.map((d) => ({ name: `${d.name} EMI`, icon: "landmark", categoryName: "Loan EMI", amount: tk(d.emi) })),
      goals: a.goals.map((g) => {
        const months = Math.max(1, (Number(g.by.slice(0, 4)) - start.getUTCFullYear()) * 12 + Number(g.by.slice(5, 7)) - 1 - start.getUTCMonth());
        return { name: g.name, icon: "target", categoryName: "Goal contribution", amount: ceilTo(tk(g.amount) / BigInt(months), 10_000n) };
      }),
      savingsBills, funBills,
      guardrail: festival?.name ?? null,
    },
  };
}

function lineRows(budgetId: string, plan: ReturnType<typeof generatePlan>) {
  return plan.map((l, i) => ({ budgetId, ...l, groupName: GROUPS[l.groupNo], sortOrder: i }));
}

/** Generate a month's budget from the assessment and real spending (priority order on the safe baseline). */
export async function generate(userId: string, month: string, templateName?: string) {
  if (await prisma.budget.findUnique({ where: { userId_month: { userId, month } } })) throw new ApiError(409, `A budget for ${month} already exists`);
  const { template, input } = await planInputs(userId, month, templateName);
  const plan = generatePlan(input);
  const budget = await prisma.budget.create({ data: { userId, month, template: template.lifeStage, safeBaseline: input.safeBaseline, expectedIncome: input.expectedIncome } });
  await prisma.budgetLine.createMany({ data: lineRows(budget.id, plan) });
  return getBudget(userId, month);
}

/** Rebuild the month with another life-stage template. Lines the user locked stay locked. */
export async function regenerate(userId: string, month: string, templateName: string) {
  const b = await find(userId, month);
  const { template, input } = await planInputs(userId, month, templateName);
  const plan = generatePlan(input);
  const lockedNames = new Set(b.lines.filter((l) => l.locked).map((l) => l.name));
  for (const l of plan) if (lockedNames.has(l.name)) l.locked = true;
  await prisma.$transaction([
    prisma.budgetLine.deleteMany({ where: { budgetId: b.id } }),
    prisma.budgetLine.createMany({ data: lineRows(b.id, plan) }),
    prisma.budget.update({ where: { id: b.id }, data: { template: template.lifeStage, safeBaseline: input.safeBaseline, expectedIncome: input.expectedIncome, surplusApplied: 0n, prevDailyAllowance: null, rebalancedAt: null } }),
  ]);
  return getBudget(userId, month);
}

export async function updateBudget(userId: string, month: string, patch: { maxCutPct: number }) {
  const b = await find(userId, month);
  await prisma.budget.update({ where: { id: b.id }, data: patch });
  return getBudget(userId, month);
}

export async function deleteBudget(userId: string, month: string) {
  const b = await find(userId, month);
  await prisma.budget.delete({ where: { id: b.id } });
  return { deleted: month };
}

/** Change what is planned for a line, or mark it non-negotiable (locked). */
export async function updateLine(userId: string, month: string, lineId: string, patch: { planned?: Paisa; locked?: boolean }) {
  const b = await find(userId, month);
  if (!b.lines.some((l) => l.id === lineId)) throw notFound("Budget line");
  await prisma.budgetLine.update({ where: { id: lineId }, data: patch });
  return getBudget(userId, month);
}

// ── Overspend rebalancer + catch-up ──

/** Preview (apply=false) or accept (apply=true) the rebalanced plan. */
export async function rebalance(userId: string, month: string, apply: boolean, catchUpMonths = 3) {
  const b = await find(userId, month);
  const { lines, unplanned, unplannedTotal } = await live(userId, b);
  const daysLeft = daysLeftIn(month);
  const r = rebalanceRule(lines, daysLeft, b.maxCutPct, unplannedTotal);
  if (r.over === 0n) throw new ApiError(409, "Nothing is overspent — no rebalance needed");
  const plan = catchUp(r.uncovered, catchUpMonths);

  if (apply) {
    const categories = await tracker.listCategories();
    let order = b.lines.length;
    await prisma.$transaction([
      // 1. Trim the flexible lines.
      ...r.cuts.map((c) => prisma.budgetLine.update({ where: { id: c.id }, data: { planned: { decrement: c.cut } } })),
      // 2. Overspent lines are raised to what was really spent.
      ...r.raises.map((x) => prisma.budgetLine.update({ where: { id: x.id }, data: { planned: x.to } })),
      // 3. Unplanned spending gets its own line, so the plan matches reality.
      ...unplanned.map((u) => {
        const c = categories.find((x) => x.name === u.category);
        const groupNo = c?.bucket === "ESSENTIALS" ? 2 : 6;
        return prisma.budgetLine.create({ data: { budgetId: b.id, groupNo, groupName: GROUPS[groupNo], name: u.category, icon: c?.icon ?? "circle-dashed", categoryName: u.category, planned: u.amount, note: "Added by the rebalancer", sortOrder: order++ } });
      }),
      prisma.budget.update({ where: { id: b.id }, data: { prevDailyAllowance: r.dailyBefore, rebalancedAt: now() } }),
      // 4. What the cuts could not cover is recovered by extra saving over the next 1–3 months.
      ...(r.uncovered > 0n ? [prisma.catchUpPlan.create({ data: { userId, fromMonth: month, total: r.uncovered, months: plan.months, perMonth: plan.perMonth } })] : []),
    ]);
  }
  const protectedLines = lines.filter((l) => l.locked || l.groupNo === 2).map((l) => l.name);
  return {
    applied: apply,
    over: toTaka(r.over), overText: formatBDT(r.over),
    cuts: r.cuts.map((c) => ({ line: c.name, cutText: formatBDT(c.cut) })),
    raises: r.raises.map((x) => ({ line: x.name, toText: formatBDT(x.to) })),
    unplanned: unplanned.map((u) => ({ category: u.category, amountText: formatBDT(u.amount) })),
    coveredText: formatBDT(r.covered),
    uncovered: toTaka(r.uncovered), uncoveredText: formatBDT(r.uncovered),
    maxCutPct: b.maxCutPct,
    protected: protectedLines,
    note: r.cuts.length
      ? `Trims ${r.cuts.map((c) => `${c.name} by ${formatBDT(c.cut)}`).join(", ")} (at most ${b.maxCutPct}% each). Essentials and locked lines stay protected.`
      : `No flexible line has room to trim (cuts are limited to ${b.maxCutPct}%). Essentials and locked lines stay protected.`,
    dailyBeforeText: formatBDT(r.dailyBefore),
    dailyAfterText: formatBDT(r.dailyAfter),
    catchUpOptions: [1, 2, 3].map((m) => ({ months: m, perMonthText: formatBDT(catchUp(r.uncovered, m).perMonth) })),
    catchUp: r.uncovered > 0n ? `Catch-up: +${formatBDT(plan.perMonth)} saved in each of the next ${plan.months} month${plan.months > 1 ? "s" : ""} until ${formatBDT(r.uncovered)} is recovered` : "Fully covered this month — no catch-up needed",
  };
}

export async function listCatchUps(userId: string) {
  const rows = await prisma.catchUpPlan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  return rows.map((c) => ({
    id: c.id, fromMonth: c.fromMonth, label: `${monthName(c.fromMonth)} overspend`, status: c.status,
    totalText: formatBDT(c.total), recoveredText: formatBDT(c.recovered), percent: percent(c.recovered, c.total),
    perMonth: toTaka(c.perMonth), perMonthText: formatBDT(c.perMonth), months: c.months,
    nextText: formatBDT(c.total - c.recovered < c.perMonth ? c.total - c.recovered : c.perMonth),
  }));
}

/** Record this month's catch-up saving: it leaves a wallet into the emergency fund (through the tracker). */
export async function saveCatchUp(userId: string, id: string, input: { walletId: string; amount?: Paisa }) {
  const c = await prisma.catchUpPlan.findFirst({ where: { id, userId } });
  if (!c) throw notFound("Catch-up plan");
  if (c.status !== "ACTIVE") throw new ApiError(409, "This catch-up is already closed");
  const left = c.total - c.recovered;
  const amount = input.amount ?? (left < c.perMonth ? left : c.perMonth);
  if (amount > left) throw new ApiError(400, `Only ${formatBDT(left)} is left to recover`);
  const category = await tracker.categoryByName(emergency.FUND_CATEGORY);
  const recorded = await tracker.recordTransaction(
    userId,
    { type: "EXPENSE", amount, walletId: input.walletId, description: `Catch-up saving · ${monthName(c.fromMonth)} overspend`, categoryId: category.id, bucket: "SAVINGS" },
    { learn: false },
  );
  const recovered = c.recovered + amount;
  await prisma.catchUpPlan.update({ where: { id }, data: { recovered, status: recovered >= c.total ? "CLOSED" : "ACTIVE" } });
  return { catchUp: (await listCatchUps(userId)).find((x) => x.id === id), transaction: recorded.transaction, wallet: recorded.wallet };
}

// ── Surplus rule and trade-off ──

/** Share extra income received this month: emergency fund → goals → personal spending. */
export async function applySurplus(userId: string, month: string) {
  const b = await find(userId, month);
  const extra = (await incomeReceived(userId, month)) - b.expectedIncome - b.surplusApplied;
  if (extra <= 0n) throw new ApiError(409, "No extra income above the plan this month");
  const need = (await emergency.gap(userId).catch(() => ({ monthlyNeeded: 0n }))).monthlyNeeded;
  const ef = efLine(b.lines);
  const goal = b.lines.find((l) => l.groupNo === 5);
  const fun = b.lines.filter((l) => l.groupNo === 6 && l.kind === "PLAN");
  const s = surplusSplit(extra, ef ? need - ef.planned : 0n);
  const personal = s.personal + (goal ? 0n : s.goals);
  const parts = spread(personal, fun.map((l) => Number(l.planned) || 1));
  await prisma.$transaction([
    ...(ef && s.ef > 0n ? [prisma.budgetLine.update({ where: { id: ef.id }, data: { planned: { increment: s.ef } } })] : []),
    ...(goal && s.goals > 0n ? [prisma.budgetLine.update({ where: { id: goal.id }, data: { planned: { increment: s.goals } } })] : []),
    ...fun.map((l, n) => prisma.budgetLine.update({ where: { id: l.id }, data: { planned: { increment: parts[n] } } })),
    prisma.budget.update({ where: { id: b.id }, data: { surplusApplied: { increment: extra } } }),
  ]);
  return { sharedText: formatBDT(extra), efText: formatBDT(s.ef), goalsText: formatBDT(goal ? s.goals : 0n), personalText: formatBDT(personal), budget: await getBudget(userId, month) };
}

/** What cutting one line every month does to the emergency-fund timeline. */
export async function tradeOff(userId: string, month: string, lineId: string, cutTaka: number) {
  const b = await find(userId, month);
  const line = b.lines.find((l) => l.id === lineId);
  if (!line) throw notFound("Budget line");
  const cut = tk(cutTaka);
  if (cut > line.planned) throw new ApiError(400, `You can't cut more than the ${formatBDT(line.planned)} planned for ${line.name}`);
  const ef = await emergency.gap(userId);
  const fundLine = efLine(b.lines);
  const saving = fundLine && fundLine.planned > 0n ? fundLine.planned : ef.monthlyNeeded;
  const r = tradeOffRule(ef.gap, saving, cut);
  return {
    line: line.name, locked: line.locked, cut: cutTaka, cutText: `${formatBDT(cut)} / month`, gapText: formatBDT(ef.gap), savingText: formatBDT(saving),
    monthsNow: r.monthsNow, monthsWithCut: r.monthsWithCut, monthsSooner: r.monthsSooner,
    message: r.monthsSooner ? `Your ${formatBDT(ef.gap)} emergency-fund gap closes ${r.monthsSooner} month${r.monthsSooner > 1 ? "s" : ""} sooner (about ${r.monthsWithCut} instead of ${r.monthsNow}).` : "No change to the emergency-fund timeline.",
  };
}

/** Accept a trade-off: the cut moves from the line into the emergency-fund line. */
export async function applyTradeOff(userId: string, month: string, lineId: string, cut: Paisa) {
  const b = await find(userId, month);
  const line = b.lines.find((l) => l.id === lineId);
  if (!line) throw notFound("Budget line");
  if (line.locked) throw new ApiError(409, `${line.name} is non-negotiable — unlock it first`);
  if (cut > line.planned) throw new ApiError(400, `You can't cut more than the ${formatBDT(line.planned)} planned for ${line.name}`);
  const ef = efLine(b.lines);
  await prisma.$transaction([
    prisma.budgetLine.update({ where: { id: line.id }, data: { planned: { decrement: cut } } }),
    ef
      ? prisma.budgetLine.update({ where: { id: ef.id }, data: { planned: { increment: cut } } })
      : prisma.budgetLine.create({ data: { budgetId: b.id, groupNo: 3, groupName: GROUPS[3], name: "Emergency fund", icon: "shield", categoryName: emergency.FUND_CATEGORY, planned: cut, sortOrder: b.lines.length } }),
  ]);
  return getBudget(userId, month);
}

// ── Festival Shield ──

/**
 * Festival sizes (Small / Moderate / Big), smallest first, each with its typical cost for this user:
 * a share of the safe baseline in their latest budget (no budget yet → no amount).
 */
export async function festivalTemplates(userId: string) {
  const [rows, latest] = await Promise.all([
    prisma.festivalTemplate.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.budget.findFirst({ where: { userId }, orderBy: { month: "desc" }, select: { safeBaseline: true } }),
  ]);
  return rows.map((t) => {
    const typical = latest ? typicalFestivalCost(latest.safeBaseline, t.budgetPct) : null;
    return {
      id: t.id, name: t.name, description: t.description, keywords: t.keywords, budgetPct: t.budgetPct, components: t.components as Share[],
      typicalText: typical === null ? null : `about ${formatBDT(typical)}`,
    };
  });
}

/** The guardrail amount: rent + utilities + groceries of the month after the festival (or the latest plan). */
async function guardrailFor(userId: string, festivalDate: Date) {
  const after = monthKey(addMonths(festivalDate, 1, 1));
  const budget =
    (await prisma.budget.findUnique({ where: { userId_month: { userId, month: after } }, include: { lines: true } })) ??
    (await prisma.budget.findFirst({ where: { userId }, orderBy: { month: "desc" }, include: { lines: true } }));
  const amount = sumPaisa((budget?.lines ?? []).filter((l) => BASICS.includes(l.categoryName ?? "")).map((l) => l.planned));
  return { amount, month: monthName(after) };
}

/**
 * Vault = opening amount + festival bonuses + top-ups recorded in the tracker since the previous festival.
 * Nothing is copied: a "Festival bonus" entry made anywhere in the app lands here automatically.
 */
async function vaultOf(userId: string, f: Festival, all: Festival[]) {
  const previous = all.filter((x) => x.date < f.date).at(-1);
  const created = dhakaDay(f.createdAt);
  const from = previous && addDays(previous.date, 1) > created ? addDays(previous.date, 1) : created;
  const to = addDays(f.date, 1);
  const [bonus, topUps] = await Promise.all([
    tracker.totalBetween(userId, "INCOME", from, to, { only: [FESTIVAL_BONUS] }),
    tracker.totalBetween(userId, "EXPENSE", from, to, { only: [FESTIVAL_VAULT] }),
  ]);
  return { bonus, topUps, total: f.openingVault + bonus + topUps };
}

async function festivalDto(userId: string, f: Festival, all: Festival[]) {
  const vault = await vaultOf(userId, f, all);
  const guard = await guardrailFor(userId, f.date);
  const shares = f.shares as Share[];
  return {
    id: f.id, name: f.name, template: f.template, date: ymd(f.date), dateLabel: fmtDay(f.date), daysLeft: daysBetween(today(), f.date), past: f.date < today(),
    vault: toTaka(vault.total), vaultText: formatBDT(vault.total),
    sources: { openingText: formatBDT(f.openingVault), bonusText: formatBDT(vault.bonus), topUpsText: formatBDT(vault.topUps) },
    shares,
    allocations: festivalPlan(vault.total, shares).map((a) => ({ label: a.label, percent: a.percent, color: a.color, amount: toTaka(a.amount), amountText: formatBDT(a.amount) })),
    guardrail: {
      amount: toTaka(guard.amount), amountText: formatBDT(guard.amount), month: guard.month,
      message: `Hangover guardrail: ${guard.month} rent, utilities and groceries (${formatBDT(guard.amount)}) are locked.`,
    },
  };
}

async function festivalsOf(userId: string) {
  return prisma.festival.findMany({ where: { userId }, orderBy: { date: "asc" } });
}

export async function listFestivals(userId: string) {
  const all = await festivalsOf(userId);
  return Promise.all(all.map((f) => festivalDto(userId, f, all)));
}

async function findFestival(userId: string, id: string) {
  const f = await prisma.festival.findFirst({ where: { id, userId } });
  if (!f) throw notFound("Festival");
  return f;
}

/** Plan a festival from a cost template (Eid: shopping, travel, Salami/Eidi…) or your own split. */
export async function createFestival(userId: string, input: { name: string; date: string; template?: string; shares?: Share[] }) {
  const date = parseYmd(input.date);
  if (date <= today()) throw new ApiError(400, "The festival date must be in the future");
  let shares = input.shares;
  if (!shares) {
    const t = await prisma.festivalTemplate.findUnique({ where: { name: input.template! } });
    if (!t) throw notFound(`Festival template "${input.template}"`);
    shares = t.components as Share[];
  }
  const f = await prisma.festival.create({ data: { userId, name: input.name, date, template: input.template ?? null, shares } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  const all = await festivalsOf(userId);
  return festivalDto(userId, f, all);
}

export async function updateFestival(userId: string, id: string, patch: { name?: string; date?: string; shares?: Share[] }) {
  await findFestival(userId, id);
  const f = await prisma.festival.update({ where: { id }, data: { name: patch.name, shares: patch.shares, date: patch.date ? parseYmd(patch.date) : undefined } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return festivalDto(userId, f, await festivalsOf(userId));
}

export async function deleteFestival(userId: string, id: string) {
  const f = await findFestival(userId, id);
  await prisma.festival.delete({ where: { id } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { deleted: id, name: f.name };
}

/** A festival bonus is recorded as income in the tracker; the vault picks it up by itself. */
export async function addBonus(userId: string, festivalId: string, input: { amount: Paisa; walletId: string; note?: string }) {
  const f = await findFestival(userId, festivalId);
  const category = await tracker.categoryByName(FESTIVAL_BONUS);
  const recorded = await tracker.recordTransaction(userId, { type: "INCOME", amount: input.amount, walletId: input.walletId, description: input.note ?? `${f.name} bonus`, categoryId: category.id }, { learn: false });
  return { festival: await festivalDto(userId, f, await festivalsOf(userId)), transaction: recorded.transaction };
}

/** Move regular money into the vault — refused if it would eat into next month's locked essentials. */
export async function topUp(userId: string, festivalId: string, input: { amount: Paisa; walletId: string }) {
  const f = await findFestival(userId, festivalId);
  const [wallets, guard] = await Promise.all([tracker.walletTotal(userId), guardrailFor(userId, f.date)]);
  const check = canTopUp(wallets.total, input.amount, guard.amount);
  if (!check.ok) {
    throw new ApiError(409, `Hangover guardrail: ${guard.month} rent, utilities and groceries (${formatBDT(guard.amount)}) are locked — you can move at most ${formatBDT(check.free)} into the vault now.`);
  }
  const category = await tracker.categoryByName(FESTIVAL_VAULT);
  const recorded = await tracker.recordTransaction(userId, { type: "EXPENSE", amount: input.amount, walletId: input.walletId, description: `${f.name} vault top-up`, categoryId: category.id, bucket: "SAVINGS" }, { learn: false });
  return { festival: await festivalDto(userId, f, await festivalsOf(userId)), transaction: recorded.transaction, wallet: recorded.wallet };
}

// ── Read and changed by the shock simulator's Recovery Mode ──

/** This month's plan lines (or the latest earlier plan), for the recovery planner. */
export async function currentLines(userId: string) {
  const b = await prisma.budget.findFirst({ where: { userId, month: { lte: monthKey(today()) } }, orderBy: { month: "desc" }, include });
  if (!b) return null;
  return { month: b.month, lines: b.lines.map((l) => ({ id: l.id, name: l.name, groupNo: l.groupNo, kind: l.kind, categoryName: l.categoryName, planned: l.planned, locked: l.locked })) };
}

/** Set several lines' planned amounts at once (the emergency budget, and putting the normal plan back). */
export async function setPlannedAmounts(userId: string, month: string, changes: { lineId: string; planned: Paisa }[]) {
  const b = await prisma.budget.findUnique({ where: { userId_month: { userId, month } }, include });
  if (!b) return 0;
  const mine = changes.filter((c) => b.lines.some((l) => l.id === c.lineId)); // lines deleted since are skipped
  await prisma.$transaction(mine.map((c) => prisma.budgetLine.update({ where: { id: c.lineId }, data: { planned: c.planned } })));
  return mine.length;
}
