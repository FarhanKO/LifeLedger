// Member 3 · Taufiqur — Financial Shock Simulator, Analytical Results and Recovery Planner.
// Starts from the user's real numbers: liquid savings (tracker wallets + emergency fund), the safe income
// and the monthly essentials, bills and EMIs (assessment), the budget (Nafis) and the bills (Farhan).
import type { RecoveryPlan, RecoveryTask, ShockScenario } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addMonths, dhakaDay, fmtDay, fmtMonth, monthKey, now, today } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import * as bills from "@/server/modules/bills/service";
import * as budget from "@/server/modules/budget/service";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import { goalImpact, recoveryChanges, recoveryPlan, recoveryProgress, sensitivity, simulate, tierOf, weeklyChecklist, type Payment, type SavedItem, type Shock } from "./rules";
import type { REAL_EVENTS } from "./schemas";

const MAX_SCENARIOS = 3;
const tk = (n: number) => toPaisa(n.toFixed(2));
const label = (m: number) => fmtMonth(addMonths(today(), m, 1)).replace(/^(\w{3})\w* /, "$1 "); // month 4 → "Mar 2027"
const short = (m: number) => label(m).split(" ")[0]; // "Mar"

// A real event ("I lost my job") becomes a typical shock so the checklist knows what happened.
type RealEvent = (typeof REAL_EVENTS)[number];
const EVENTS: Record<RealEvent, { label: string; shock: Shock }> = {
  JOB_LOSS: { label: "I lost my job", shock: { type: "JOB_LOSS", startMonth: 1, months: 3, severance: 0 } },
  INCOME_CUT: { label: "My income dropped", shock: { type: "INCOME_CUT", startMonth: 1, months: 3, percent: 50 } },
  MEDICAL: { label: "Medical emergency", shock: { type: "MEDICAL", month: 1, bill: 0, insurancePct: 0 } },
  REPAIR: { label: "Unexpected repair", shock: { type: "REPAIR", month: 1, cost: 0 } },
  DEPENDENT: { label: "A new dependent", shock: { type: "DEPENDENT", startMonth: 1, monthlyCost: 0 } },
};

/** The starting point: today's liquid savings, safe income, and monthly needs split for the waterfall. */
async function startingPoint(userId: string) {
  const [base, latest] = await Promise.all([emergency.simulationBase(userId), onboarding.latestAnswers(userId)]);
  const a = latest!.answers; // simulationBase already checked the assessment exists
  const emis = a.debts.reduce((s, d) => s + tk(d.emi), 0n);
  const needs = [
    { label: "Rent & family", amount: tk(a.housing.type === "RENT" ? a.housing.rent : 0) + tk(a.household.monthlySupport) },
    { label: "Bills", amount: tk(a.obligations.utilities) + tk(a.obligations.other) },
    { label: "Loan EMIs", amount: emis },
  ];
  return { base, needs, goals: a.goals.map((g) => g.name) };
}

/** Every monthly payment, for the tiers: the budget's lines + monthly bills the budget has no line for. */
async function payments(userId: string) {
  const [plan, monthly] = await Promise.all([budget.currentLines(userId), bills.monthlyBills(userId)]);
  const lines = plan?.lines ?? [];
  const covered = new Set(lines.map((l) => l.categoryName).filter(Boolean));
  const list: Payment[] = [
    ...lines.map((l) => ({ id: l.id, source: "LINE" as const, name: l.name, categoryName: l.categoryName, kind: l.kind, amount: l.planned, locked: l.locked })),
    ...monthly.filter((b) => !covered.has(b.categoryName)).map((b) => ({ id: b.id, source: "BILL" as const, name: b.name, categoryName: b.categoryName, amount: b.amount, locked: false })),
  ];
  return { month: plan?.month ?? null, list };
}

/** Recovery tiers for the results screen: what to keep, protect and defer, Tier 3 first. */
async function planFor(userId: string) {
  const p = await payments(userId);
  const plan = recoveryPlan(p.list);
  const describe = (x: (typeof plan.items)[number]) =>
    x.action === "PAUSE" ? `Pause ${x.name} ${formatBDT(x.amount)}`
    : x.action === "REDUCE" ? `${x.name} ${formatBDT(x.amount)} → ${formatBDT(x.keep)}`
    : x.action === "RESCHEDULE" ? `${x.name} ${formatBDT(x.amount)} → ask the lender to reschedule`
    : `${x.name}${x.locked && x.tier === 3 ? " (locked)" : ""} ${formatBDT(x.amount)}`;
  const titles = ["Tier 1 · Survival — keep", "Tier 2 · Protect income & credit", "Tier 3 · Defer first"];
  return {
    month: p.month, plan,
    tiers: plan.tiers.map((t) => ({
      tier: t.tier, title: titles[t.tier - 1], tone: ["red", "amber", "blue"][t.tier - 1], totalText: formatBDT(t.total),
      items: t.items.map((x) => ({ name: x.name, action: x.action, text: describe(x), freedText: x.freed > 0n ? formatBDT(x.freed) : null })),
    })),
    freedText: formatBDT(plan.freed),
    nextSteps: [
      ...plan.items.filter((x) => x.action === "RESCHEDULE").map((x) => `Ask your lender to reschedule the ${x.name} — a bank letter template is in Emergency help`),
      ...(plan.cuts.some((x) => x.categoryName === "Goal contribution") ? ["Goal contributions pause until savings recover"] : []),
      "Pay Tier 1 first, then Tier 2; defer everything in Tier 3",
    ],
  };
}

/** Run the simulation and turn it into everything the results screen shows. */
async function analyse(userId: string, shocks: Shock[]) {
  const { base, needs, goals } = await startingPoint(userId);
  const input = { liquid: base.liquid, baseline: base.baseline, needs, safeZone: base.essentials, shocks };
  const r = simulate(input);
  const [before, after, fund, recovery] = await Promise.all([
    emergency.scoreWith(userId, {}),
    emergency.scoreWith(userId, { liquid: r.lowest.balance > 0n ? r.lowest.balance : 0n, monthlySaving: 0n }),
    emergency.fundStatus(userId),
    planFor(userId),
  ]);
  const lowestKept = r.lowest.balance > 0n ? r.lowest.balance : 0n;
  const delays = goalImpact(goals, r.pausedMonths, { saved: fund.saved, used: base.liquid - lowestKept, monthly: fund.monthlyNeeded });
  // Bills at risk: Tier 1 and Tier 2 bills due in the month the money runs out.
  const atRisk = r.cashOut ? (await bills.billsDueIn(userId, monthKey(addMonths(today(), r.cashOut.month, 1)))).filter((b) => tierOf(b) < 3).sort((x, y) => (y.amount > x.amount ? 1 : -1)).slice(0, 3) : [];
  const range = r.shortfallMonths.length ? `${short(r.shortfallMonths[0])}${r.shortfallMonths.length > 1 ? ` – ${short(r.shortfallMonths.at(-1)!)}` : ""}` : "";

  const kpis = [
    { label: "Cash-out month", value: r.cashOut ? label(r.cashOut.month) : "Never", sub: r.cashOut ? `Month ${r.cashOut.month} of 12` : "Stays above zero", tone: r.cashOut ? "red" : "green" },
    { label: "Lowest balance", value: formatBDT(r.lowest.balance), sub: `In ${fmtMonth(addMonths(today(), r.lowest.month, 1)).split(" ")[0]}`, tone: r.lowest.balance < 0n ? "red" : "ink" },
    { label: "Runway", value: `${r.runwayAfter} months`, sub: `${r.runwayBefore} before shocks`, tone: r.runwayAfter < (r.runwayBefore ?? 0) ? "amber" : "ink" },
    { label: "Total shortfall", value: formatBDT(r.shortfall), sub: r.shortfall > 0n ? range : "None", tone: r.shortfall > 0n ? "red" : "green" },
    { label: "Goals delayed", value: `${delays.length} goal${delays.length === 1 ? "" : "s"}`, sub: delays.length ? delays.map((d) => `${d.name} +${d.months} mo`).join(" · ") : "No delay", tone: delays.length ? "amber" : "green" },
    { label: "Resilience score", value: `${before.score} → ${after.score}`, sub: `${before.band.name} → ${after.band.name}`, tone: after.score < before.score ? "red" : "green" },
  ];
  // Plain-language summary from the same numbers (template text, labelled Educational; no AI computes anything).
  const summary = r.cashOut
    ? `With these shocks your savings run out in ${label(r.cashOut.month)} and fall to ${formatBDT(r.lowest.balance)}. ` +
      `${atRisk.length ? `${atRisk.map((b) => b.name).join(" and ")} are at risk that month. ` : ""}` +
      `Recovery Mode pauses ${recovery.freedText} a month of Tier 3 spending so the money you have lasts longer.`
    : `Your savings stay above zero all year; the lowest point is ${formatBDT(r.lowest.balance)} in ${fmtMonth(addMonths(today(), r.lowest.month, 1)).split(" ")[0]}. ` +
      (r.pausedMonths ? `Goal contributions pause for ${r.pausedMonths} month${r.pausedMonths > 1 ? "s" : ""} while you are under the safe zone.` : "You never drop under the safe zone.");

  return {
    startingPoint: { liquidText: formatBDT(base.liquid), needsText: formatBDT(needs.reduce((s, n) => s + n.amount, 0n)), baselineText: formatBDT(base.baseline) },
    kpis,
    months: [short(0), ...r.rows.map((row) => short(row.month))],
    balances: [toTaka(base.liquid), ...r.rows.map((row) => toTaka(row.balance))],
    safeZone: toTaka(base.essentials), safeZoneText: formatBDT(base.essentials),
    lowest: { month: r.lowest.month, text: formatBDT(r.lowest.balance) },
    waterfall: r.waterfall.map((w) => ({ label: w.label, value: toTaka(w.value), kind: w.kind })),
    categoryImpact: r.categoryImpact.map((c) => ({ label: c.label, amountText: formatBDT(c.amount), percent: c.percent, shock: c.shock })),
    billsAtRisk: r.cashOut ? { month: short(r.cashOut.month), bills: atRisk.map((b) => ({ name: b.name, amountText: formatBDT(b.amount) })) } : null,
    goalDelays: delays,
    sensitivity: sensitivity(input),
    summary: { label: "Educational", text: summary },
    recovery: { tiers: recovery.tiers, freedText: recovery.freedText, nextSteps: recovery.nextSteps },
  };
}

function scenarioDto(s: ShockScenario) {
  return { id: s.id, name: s.name, title: s.title, shocks: s.shocks as Shock[], updatedAt: s.updatedAt };
}

async function find(userId: string, id: string) {
  const s = await prisma.shockScenario.findFirst({ where: { id, userId } });
  if (!s) throw notFound("Scenario");
  return s;
}

// ── Scenarios ──

export const run = (userId: string, shocks: Shock[]) => analyse(userId, shocks);

export async function save(userId: string, input: { name: string; title: string; shocks: Shock[] }) {
  const count = await prisma.shockScenario.count({ where: { userId } });
  if (count >= MAX_SCENARIOS) throw new ApiError(409, `You can keep up to ${MAX_SCENARIOS} scenarios — delete one first`);
  const s = await prisma.shockScenario.create({ data: { userId, ...input } });
  return { scenario: scenarioDto(s), results: await analyse(userId, input.shocks) };
}

export async function list(userId: string) {
  const rows = await prisma.shockScenario.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return Promise.all(rows.map(async (s) => {
    const r = await analyse(userId, s.shocks as Shock[]);
    return { ...scenarioDto(s), headline: { cashOut: r.kpis[0].value, lowest: r.kpis[1].value, score: r.kpis[5].value } };
  }));
}

export async function get(userId: string, id: string) {
  const s = await find(userId, id);
  return { scenario: scenarioDto(s), results: await analyse(userId, s.shocks as Shock[]) };
}

export async function update(userId: string, id: string, patch: Partial<{ name: string; title: string; shocks: Shock[] }>) {
  await find(userId, id);
  await prisma.shockScenario.update({ where: { id }, data: patch });
  return get(userId, id);
}

export async function remove(userId: string, id: string) {
  const s = await find(userId, id);
  await prisma.shockScenario.delete({ where: { id } });
  return { deleted: id, name: s.name };
}

/** Compare up to three saved scenarios side by side (the same KPIs for each). */
export async function compare(userId: string, ids: string[]) {
  return Promise.all(ids.map(async (id) => {
    const { scenario, results } = await get(userId, id);
    return { id, name: scenario.name, title: scenario.title, kpis: results.kpis.map((k) => ({ label: k.label, value: k.value, tone: k.tone })) };
  }));
}

// ── Recovery Mode ──

function recoveryDto(p: RecoveryPlan & { tasks: RecoveryTask[] }, current: Paisa) {
  const progress = recoveryProgress(p.preShockLiquid, p.lowestLiquid, current);
  const done = p.tasks.filter((t) => t.done).length;
  return {
    id: p.id, trigger: p.trigger, status: p.status, scenarioId: p.scenarioId,
    startedText: fmtDay(dhakaDay(p.startedAt)), endedText: p.endedAt ? fmtDay(dhakaDay(p.endedAt)) : null,
    preShockText: formatBDT(p.preShockLiquid), lowestText: formatBDT(p.lowestLiquid), currentText: formatBDT(current),
    freedText: `${formatBDT(p.monthlyFreed)} / month`,
    progress: { ...progress, toGoText: formatBDT(progress.toGo) },
    message: !progress.dipped
      ? "Your savings haven't dropped yet — keep following the emergency budget."
      : progress.recovered
        ? "Savings are back at their pre-shock level. You can restore your normal plan."
        : `${formatBDT(progress.toGo)} to go until your savings are back at ${formatBDT(p.preShockLiquid)}.`,
    paused: (p.savedLines as SavedItem[]).map((s) => s.name),
    statusText: p.status === "ACTIVE" ? "On" : p.status === "RESTORED" ? "Ended · savings recovered" : "Turned off · changes undone",
    budgetMonthText: p.budgetMonth ? fmtMonth(new Date(`${p.budgetMonth}-01T00:00:00Z`)) : null,
    // What the plan changed: normal amount → amount while Recovery Mode is on (put back when it ends).
    changes: recoveryChanges(p.savedLines as SavedItem[]).map((c) => ({
      name: c.name, where: c.where, paused: c.paused,
      beforeText: formatBDT(tk(c.before)),
      duringText: c.during === null ? "trimmed" : c.paused ? "paused" : formatBDT(tk(c.during)),
    })),
    tasksDone: done, tasksTotal: p.tasks.length,
    weeks: [1, 2, 3, 4].map((w) => ({ week: w, tasks: p.tasks.filter((t) => t.week === w).map((t) => ({ id: t.id, title: t.title, done: t.done })) })),
  };
}

/** The active plan (lowest savings updated from today's liquid), or the most recent one. */
export async function recoveryStatus(userId: string) {
  const p = await prisma.recoveryPlan.findFirst({ where: { userId }, orderBy: { startedAt: "desc" }, include: { tasks: { orderBy: { sortOrder: "asc" } } } });
  if (!p) return null;
  const current = (await emergency.simulationBase(userId)).liquid;
  if (p.status === "ACTIVE" && current < p.lowestLiquid) {
    await prisma.recoveryPlan.update({ where: { id: p.id }, data: { lowestLiquid: current } });
    p.lowestLiquid = current;
  }
  return recoveryDto(p, current);
}

/** Every recovery plan that has ended, newest first — so the user can still see what each one changed. */
export async function recoveryHistory(userId: string) {
  const plans = await prisma.recoveryPlan.findMany({ where: { userId, status: { not: "ACTIVE" } }, orderBy: { startedAt: "desc" }, include: { tasks: { orderBy: { sortOrder: "asc" } } } });
  if (!plans.length) return [];
  const current = (await emergency.simulationBase(userId)).liquid;
  return plans.map((p) => recoveryDto(p, current));
}

/** Activate Recovery Mode: apply the emergency budget, pause Tier 3 bills and create the weekly checklist. */
export async function activateRecovery(userId: string, input: { scenarioId?: string; event?: RealEvent }) {
  if (await prisma.recoveryPlan.findFirst({ where: { userId, status: "ACTIVE" } })) throw new ApiError(409, "Recovery Mode is already on");
  const scenario = input.scenarioId ? await find(userId, input.scenarioId) : null;
  const shocks = scenario ? (scenario.shocks as Shock[]) : [EVENTS[input.event!].shock];
  const trigger = scenario ? `${scenario.name} · ${scenario.title}` : `Real event · ${EVENTS[input.event!].label}`;
  const { month, plan } = await planFor(userId);
  if (!plan.cuts.length) throw new ApiError(409, "Nothing in Tier 3 to defer — your plan is already an emergency budget");
  const liquid = (await emergency.simulationBase(userId)).liquid;

  // 1. The emergency budget: Tier 3 lines drop to what they keep; Tier 3 bills pause.
  const lineCuts = plan.cuts.filter((c) => c.source === "LINE");
  const billCuts = plan.cuts.filter((c) => c.source === "BILL");
  if (month) await budget.setPlannedAmounts(userId, month, lineCuts.map((c) => ({ lineId: c.id, planned: c.keep })));
  await bills.setBillsActive(userId, billCuts.map((c) => c.id), false);

  // 2. Remember the normal plan (to put back later) and create the checklist.
  const savedLines: SavedItem[] = plan.cuts.map((c) => ({ source: c.source, id: c.id, name: c.name, planned: toTaka(c.amount), keep: toTaka(c.keep) }));
  const tasks = weeklyChecklist(plan, shocks, formatBDT(liquid));
  await prisma.recoveryPlan.create({
    data: {
      userId, scenarioId: scenario?.id ?? null, trigger, startedAt: now(), preShockLiquid: liquid, lowestLiquid: liquid, monthlyFreed: plan.freed, budgetMonth: month, savedLines,
      tasks: { create: tasks.map((t, i) => ({ ...t, sortOrder: i })) },
    },
  });
  return recoveryStatus(userId);
}

async function findPlan(userId: string, id: string) {
  const p = await prisma.recoveryPlan.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Recovery plan");
  if (p.status !== "ACTIVE") throw new ApiError(409, "This recovery plan has already ended");
  return p;
}

/** Put the normal plan back: lines get their old amounts, paused bills resume. */
async function putBack(userId: string, p: RecoveryPlan) {
  const saved = p.savedLines as SavedItem[];
  if (p.budgetMonth) await budget.setPlannedAmounts(userId, p.budgetMonth, saved.filter((s) => s.source === "LINE").map((s) => ({ lineId: s.id, planned: tk(s.planned) })));
  await bills.setBillsActive(userId, saved.filter((s) => s.source === "BILL").map((s) => s.id), true);
}

/** Restore the normal plan — only once savings are back at the pre-shock level. */
export async function restore(userId: string, id: string) {
  const p = await findPlan(userId, id);
  const current = (await emergency.simulationBase(userId)).liquid;
  const lowest = current < p.lowestLiquid ? current : p.lowestLiquid;
  if (!recoveryProgress(p.preShockLiquid, lowest, current).recovered) {
    throw new ApiError(409, `Not yet — savings are ${formatBDT(current)}, the pre-shock level is ${formatBDT(p.preShockLiquid)}. Stop Recovery Mode instead if you want to end it early.`);
  }
  await putBack(userId, p);
  await prisma.recoveryPlan.update({ where: { id }, data: { status: "RESTORED", lowestLiquid: lowest, endedAt: now() } });
  return recoveryStatus(userId);
}

/** Turn Recovery Mode off early and undo its changes (the normal plan is put back; the plan stays in the history). */
export async function stopRecovery(userId: string, id: string) {
  const p = await findPlan(userId, id);
  await putBack(userId, p);
  await prisma.recoveryPlan.update({ where: { id }, data: { status: "STOPPED", endedAt: now() } });
  return recoveryStatus(userId);
}

/** Tick a checklist task. */
export async function setTask(userId: string, taskId: string, done: boolean) {
  const t = await prisma.recoveryTask.findFirst({ where: { id: taskId, plan: { userId } } });
  if (!t) throw notFound("Checklist task");
  await prisma.recoveryTask.update({ where: { id: taskId }, data: { done, doneAt: done ? now() : null } });
  return recoveryStatus(userId);
}

/** Latest saved scenario with results, for the simulator page. */
export async function latestScenario(userId: string) {
  const s = await prisma.shockScenario.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } });
  return s ? get(userId, s.id) : null;
}
