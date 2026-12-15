// Member 4 · Shifat — Life-Event Financial Planner & Adaptive Re-Planning.
// Plan a big event (marriage, a child, moving out, studies, a home…) at today's prices, see its inflation-adjusted
// cost, the monthly saving it needs and whether it is affordable. When it happens, the assessment is updated and
// everything (life stage, emergency target, next budget, insights) re-plans from it.
import type { LifeEventPlan } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, sumPaisa, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addMonths, fmtMonth, monthKey, now, parseYmd, today, ymd } from "@/server/core/time";
import { emit } from "@/server/infra/events";
import { prisma } from "@/server/infra/db";
import * as budget from "@/server/modules/budget/service";
import * as emergency from "@/server/modules/emergency/service";
import * as goals from "@/server/modules/goals/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { assessmentChange, earliestAffordableMonths, futureCost, monthlyNeeded, trimToFit, verdict, yearsUntil, type Verdict } from "./rules";

type Component = { label: string; amount: number; included: boolean };

const VERDICT: Record<Verdict, { label: string; tone: string }> = {
  AFFORDABLE: { label: "Affordable", tone: "green" },
  WITH_ADJUSTMENTS: { label: "Affordable with adjustments", tone: "amber" },
  NOT_YET: { label: "Not yet affordable", tone: "red" },
};
const GOAL_KIND: Record<string, string> = { MARRIAGE: "MARRIAGE", EDUCATION_LOCAL: "EDUCATION", EDUCATION_ABROAD: "EDUCATION", HOME: "HOME", CHILD: "OTHER", MOVING_OUT: "HOME", JOB_CHANGE: "OTHER", BUSINESS: "OTHER" };

export async function templates() {
  const rows = await prisma.lifeEventTemplate.findMany({ orderBy: { sortOrder: "asc" } });
  return rows.map((t) => ({ type: t.type, name: t.name, icon: t.icon, components: t.components as { label: string; amount: number }[], monthlyCost: toTaka(t.monthlyCost), monthlyCostText: formatBDT(t.monthlyCost) }));
}

/** The money the user can put towards a new event: free savings capacity and flexible discretionary spending. */
async function room(userId: string) {
  const [g, lines, plan] = await Promise.all([goals.list(userId), budget.currentLines(userId), onboarding.planningInputs(userId)]);
  const free = toPaisa((g.waterfall.find((w) => w.key === "FREE")?.allocated ?? 0).toFixed(2));
  // Up to 30% of planned discretionary spending (group 6) could be trimmed for a big event.
  const discretionary = sumPaisa((lines?.lines ?? []).filter((l) => l.groupNo === 6).map((l) => l.planned));
  const flexible = (discretionary * 30n) / 100n;
  const start = addMonths(today(), -3, 1);
  const end = addMonths(today(), 0, 1);
  const [income, spent] = await Promise.all([tracker.totalBetween(userId, "INCOME", start, end), tracker.bucketTotal(userId, ["ESSENTIALS", "DISCRETIONARY", "DEBT"], start, end)]);
  const surplus = (income - spent) / 3n;
  return { free, flexible, surplus: surplus > 0n ? surplus : 0n, essentials: plan?.essentials ?? 0n };
}

/** The full calculation for an event (used for the live preview and for saved plans). */
async function evaluate(userId: string, x: { type: string; eventDate: Date; components: Component[]; monthlyCost: Paisa; inflationBps: number; savedSoFar: Paisa }) {
  const t = today();
  const todayCost = toPaisa(x.components.filter((c) => c.included).reduce((a, c) => a + c.amount, 0).toFixed(2));
  const years = yearsUntil(t, x.eventDate);
  const months = Math.max(1, (x.eventDate.getUTCFullYear() - t.getUTCFullYear()) * 12 + x.eventDate.getUTCMonth() - t.getUTCMonth());
  const cost = futureCost(todayCost, years, x.inflationBps);
  const needed = monthlyNeeded(cost, x.savedSoFar, months);
  const r = await room(userId);
  const v = verdict({ needed, free: r.free, flexible: r.flexible, ongoing: x.monthlyCost, surplus: r.surplus });
  const earliest = v === "AFFORDABLE" ? null : earliestAffordableMonths(todayCost, x.savedSoFar, x.inflationBps, r.free);
  const trim = v === "AFFORDABLE" ? null : trimToFit(todayCost, x.savedSoFar, years, months, x.inflationBps, r.free);
  const fund = await emergency.overview(userId).catch(() => null);
  return {
    todayCost: toTaka(todayCost), todayCostText: formatBDT(todayCost),
    years: Math.round(years * 10) / 10, months,
    futureCost: toTaka(cost), futureCostText: formatBDT(cost), inflationText: `${x.inflationBps / 100}% a year`,
    monthlyNeeded: toTaka(needed), monthlyNeededText: formatBDT(needed),
    freeText: formatBDT(r.free), flexibleText: formatBDT(r.flexible), surplusText: formatBDT(r.surplus),
    verdict: { key: v, ...VERDICT[v] },
    options: [
      earliest !== null ? { key: "MOVE", text: `Move it to ${fmtMonth(addMonths(t, earliest, 1))} — then ${formatBDT(r.free)} a month is enough.` } : null,
      trim !== null ? { key: "TRIM", text: `Trim the plan by ${trim}% (${formatBDT((todayCost * BigInt(trim)) / 100n)} at today's prices) to fit your free savings.` } : null,
      v !== "AFFORDABLE" ? { key: "FLEX", text: `Cut discretionary spending by up to ${formatBDT(r.flexible)} a month in your budget.` } : null,
    ].filter(Boolean),
    // What the event changes once it happens (shown before it is confirmed).
    impact: {
      monthlyCostText: formatBDT(x.monthlyCost),
      essentialsAfterText: formatBDT(r.essentials + x.monthlyCost),
      fundTargetNow: fund?.targetText ?? null,
      fundTargetAfter: fund ? formatBDT((r.essentials + x.monthlyCost) * BigInt(fund.months.total + (x.type === "CHILD" && fund.months.forDependents < 3 ? 1 : 0))) : null,
    },
  };
}

async function toPlanDto(userId: string, p: LifeEventPlan) {
  const components = p.components as Component[];
  return {
    id: p.id, type: p.type, name: p.name, eventDate: ymd(p.eventDate), eventLabel: fmtMonth(p.eventDate),
    components, monthlyCost: toTaka(p.monthlyCost), inflationPct: p.inflationBps / 100, savedSoFar: toTaka(p.savedSoFar), savedSoFarText: formatBDT(p.savedSoFar),
    status: p.status, goalId: p.goalId, whatChanged: p.whatChanged, happenedOn: p.happenedOn ? ymd(p.happenedOn) : null,
    result: p.status === "PLANNED" ? await evaluate(userId, { type: p.type, eventDate: p.eventDate, components, monthlyCost: p.monthlyCost, inflationBps: p.inflationBps, savedSoFar: p.savedSoFar }) : null,
  };
}

export async function list(userId: string) {
  const plans = await prisma.lifeEventPlan.findMany({ where: { userId }, orderBy: [{ status: "asc" }, { eventDate: "asc" }] });
  return { plans: await Promise.all(plans.map((p) => toPlanDto(userId, p))), templates: await templates() };
}

type PlanInput = { type: string; name?: string; eventDate: string; components?: Component[]; monthlyCost?: Paisa; inflationPct?: number; savedSoFar?: Paisa };

/** Fill missing parts from the admin's template for that event type. */
async function withDefaults(input: PlanInput) {
  const t = await prisma.lifeEventTemplate.findUnique({ where: { type: input.type } });
  if (!t) throw notFound("Life-event type");
  const year = await prisma.taxYear.findFirst({ where: { active: true }, select: { inflationPct: true } });
  const eventDate = parseYmd(input.eventDate);
  if (eventDate <= today()) throw new ApiError(400, "Pick a date in the future");
  return {
    type: t.type, name: input.name ?? t.name, eventDate,
    components: input.components ?? (t.components as { label: string; amount: number }[]).map((c) => ({ ...c, included: true })),
    monthlyCost: input.monthlyCost ?? t.monthlyCost,
    inflationBps: Math.round((input.inflationPct ?? year?.inflationPct ?? 9) * 100),
    savedSoFar: input.savedSoFar ?? 0n,
  };
}

/** Live preview without saving. */
export async function preview(userId: string, input: PlanInput) {
  const x = await withDefaults(input);
  return { ...x, eventDate: ymd(x.eventDate), monthlyCost: toTaka(x.monthlyCost), savedSoFar: toTaka(x.savedSoFar), result: await evaluate(userId, x) };
}

export async function create(userId: string, input: PlanInput) {
  const x = await withDefaults(input);
  const p = await prisma.lifeEventPlan.create({ data: { userId, ...x, createdAt: now() } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return toPlanDto(userId, p);
}

export async function update(userId: string, id: string, input: Partial<PlanInput>) {
  const p = await prisma.lifeEventPlan.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Life-event plan");
  if (p.status !== "PLANNED") throw new ApiError(409, "This event already happened");
  if (input.eventDate && parseYmd(input.eventDate) <= today()) throw new ApiError(400, "Pick a date in the future");
  const updated = await prisma.lifeEventPlan.update({
    where: { id },
    data: {
      name: input.name, eventDate: input.eventDate ? parseYmd(input.eventDate) : undefined, components: input.components,
      monthlyCost: input.monthlyCost, savedSoFar: input.savedSoFar, inflationBps: input.inflationPct === undefined ? undefined : Math.round(input.inflationPct * 100),
    },
  });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return toPlanDto(userId, updated);
}

export async function remove(userId: string, id: string) {
  const p = await prisma.lifeEventPlan.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Life-event plan");
  await prisma.lifeEventPlan.delete({ where: { id } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { deleted: id, name: p.name };
}

/** Save the event as a savings goal (target = the inflation-adjusted cost, by the event date). */
export async function saveAsGoal(userId: string, id: string) {
  const p = await prisma.lifeEventPlan.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Life-event plan");
  if (p.goalId) throw new ApiError(409, "This event is already a goal");
  const dto = await toPlanDto(userId, p);
  const g = await goals.create(userId, {
    name: p.name, kind: GOAL_KIND[p.type] ?? "OTHER", target: toPaisa(dto.result!.futureCost.toFixed(2)), targetDate: ymd(p.eventDate),
    priority: 2, openingSaved: p.savedSoFar, lifeEventId: p.id,
  });
  await prisma.lifeEventPlan.update({ where: { id }, data: { goalId: g.id } }); // goals.create already announced it
  return toPlanDto(userId, (await prisma.lifeEventPlan.findUniqueOrThrow({ where: { id } })));
}

/**
 * Adaptive re-planning: the event happened. The assessment gets a new version with the changes, which moves the
 * life stage and emergency target; next month's budget is generated from it; a "What changed" summary is stored.
 */
export async function happened(userId: string, id: string, happenedOn?: string) {
  const p = await prisma.lifeEventPlan.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Life-event plan");
  if (p.status === "HAPPENED") throw new ApiError(409, "Already confirmed");
  const [fundBefore, scoreBefore, planBefore] = await Promise.all([emergency.overview(userId).catch(() => null), emergency.score(userId).catch(() => null), onboarding.planningInputs(userId)]);

  const change = assessmentChange(p.type, toTaka(p.monthlyCost));
  const applied = await onboarding.applyLifeEvent(userId, change, `${p.name} happened — the assessment was updated automatically.`);

  const [fundAfter, scoreAfter] = await Promise.all([emergency.overview(userId).catch(() => null), emergency.score(userId).catch(() => null)]);
  const nextMonth = monthKey(addMonths(today(), 1, 1));
  let budgetNote: string;
  try {
    await budget.generate(userId, nextMonth);
    budgetNote = `${fmtMonth(addMonths(today(), 1, 1))} budget generated from the new situation`;
  } catch {
    budgetNote = `${fmtMonth(addMonths(today(), 1, 1))} budget already exists — regenerate it on the Budget page to use the new situation`;
  }
  const whatChanged = [
    { label: "Life stage", before: applied.previousLifeStage, after: applied.lifeStage },
    { label: "Essential expenses", before: planBefore ? formatBDT(planBefore.essentials) : "—", after: formatBDT(toPaisa(applied.essentials.toFixed(2))) },
    { label: "Emergency fund target", before: fundBefore?.targetText ?? "—", after: fundAfter?.targetText ?? "—" },
    { label: "Resilience score", before: scoreBefore ? String(scoreBefore.score) : "—", after: scoreAfter ? String(scoreAfter.score) : "—" },
    { label: "Budget", before: "", after: budgetNote },
    { label: "Assessment", before: "", after: `Version ${applied.version} saved` },
  ].map((c) => (c.before && c.before === c.after ? { ...c, before: "", after: `${c.after} (unchanged)` } : c));
  await prisma.lifeEventPlan.update({ where: { id }, data: { status: "HAPPENED", happenedOn: happenedOn ? parseYmd(happenedOn) : today(), whatChanged } });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { plan: await toPlanDto(userId, (await prisma.lifeEventPlan.findUniqueOrThrow({ where: { id } }))), whatChanged };
}

// ── Admin: event templates ──

export async function updateTemplate(type: string, patch: { name?: string; components?: { label: string; amount: number }[]; monthlyCost?: Paisa }) {
  if (!(await prisma.lifeEventTemplate.findUnique({ where: { type } }))) throw notFound("Life-event type");
  await prisma.lifeEventTemplate.update({ where: { type }, data: patch });
  return templates();
}
