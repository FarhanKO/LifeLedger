// Member 2 · Nafis — Savings Goal Planner.
// Saved = money already put aside + every contribution, and each contribution is a tracker expense (Goals bucket).
// The emergency fund is shown as the first goal, read live from the emergency module.
import type { Goal, GoalContribution } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, percent, sumPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addMonths, dhakaDay, fmtDay, fmtMonth, now, parseYmd, today, ymd } from "@/server/core/time";
import { emit } from "@/server/infra/events";
import { prisma } from "@/server/infra/db";
import * as budget from "@/server/modules/budget/service";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { expectedByNow, goalOptions, goalStatus, milestones, monthsLeft, requiredMonthly, waterfall, type GoalStatus } from "./rules";

export const GOAL_CATEGORY = "Goal contribution";

export const KINDS: Record<string, { label: string; icon: string }> = {
  MARRIAGE: { label: "Marriage", icon: "heart" },
  EDUCATION: { label: "Education", icon: "graduation-cap" },
  TRAVEL: { label: "Travel", icon: "plane" },
  HOME: { label: "Home", icon: "house" },
  HAJJ: { label: "Hajj / Umrah", icon: "moon" },
  GADGET: { label: "Gadget", icon: "laptop" },
  OTHER: { label: "Other", icon: "target" },
};

const STATUS: Record<GoalStatus, { label: string; tone: string }> = {
  ON_TRACK: { label: "On track", tone: "green" },
  AT_RISK: { label: "At risk", tone: "amber" },
  NOT_FEASIBLE: { label: "Not feasible", tone: "red" },
  DONE: { label: "Reached", tone: "green" },
};

type GoalRow = Goal & { contributions: GoalContribution[] };

const savedOf = (g: GoalRow): Paisa => g.openingSaved + sumPaisa(g.contributions.map((c) => c.amount));

/**
 * Monthly savings capacity: what this month's budget plans for emergency saving and goals (a locked DPS line is a
 * contract, so it doesn't count). Without a budget, the average surplus of the last three months.
 */
export async function capacity(userId: string): Promise<{ amount: Paisa; source: string }> {
  const plan = await budget.currentLines(userId);
  if (plan) {
    const lines = plan.lines.filter((l) => (l.groupNo === 3 && !l.locked) || l.groupNo === 5);
    return { amount: sumPaisa(lines.map((l) => l.planned)), source: `${fmtMonth(parseYmd(`${plan.month}-01`))} budget: emergency saving + goals` };
  }
  const start = addMonths(today(), -3, 1);
  const end = addMonths(today(), 0, 1);
  const [income, spent] = await Promise.all([
    tracker.totalBetween(userId, "INCOME", start, end),
    tracker.bucketTotal(userId, ["ESSENTIALS", "DISCRETIONARY", "DEBT"], start, end),
  ]);
  const avg = (income - spent) / 3n;
  return { amount: avg > 0n ? avg : 0n, source: "Average surplus of the last 3 months" };
}

async function findGoals(userId: string) {
  return prisma.goal.findMany({ where: { userId }, include: { contributions: { orderBy: { madeOn: "asc" } } }, orderBy: [{ priority: "asc" }, { targetDate: "asc" }] });
}

/** All goals with the "What should I do first?" waterfall, statuses, milestones and options. */
export async function list(userId: string) {
  const [goals, cap, plan, fund, gap, highDebt] = await Promise.all([
    findGoals(userId),
    capacity(userId),
    onboarding.planningInputs(userId),
    emergency.overview(userId).catch(() => null),
    emergency.gap(userId).catch(() => ({ gap: 0n, monthlyNeeded: 0n })),
    debt.highInterestBalance(userId),
  ]);
  const t = today();
  const fundStatus = fund ? await emergency.fundStatus(userId) : { saved: 0n, monthlyNeeded: 0n };
  const info = goals.map((g) => {
    const saved = savedOf(g);
    const months = monthsLeft(t, g.targetDate);
    return { g, saved, months, required: requiredMonthly(g.target, saved, months) };
  });
  const steps = waterfall({
    capacity: cap.amount, essentials: plan?.essentials ?? 0n, efSaved: fundStatus.saved, efMonthly: gap.monthlyNeeded, efGap: gap.gap,
    highInterestDebt: highDebt, goals: info.map((x) => ({ id: x.g.id, name: x.g.name, required: x.required, priority: x.g.priority, targetDate: x.g.targetDate })),
  });

  const dto = info.map(({ g, saved, months, required }) => {
    const allocated = steps.find((s) => s.goalId === g.id)?.allocated ?? 0n;
    const expected = expectedByNow(g.target, dhakaDay(g.createdAt), g.targetDate, t);
    const status = goalStatus({ required, allocated, capacity: cap.amount, saved, target: g.target, expectedByNow: expected });
    const remaining = g.target > saved ? g.target - saved : 0n;
    const opts = goalOptions({ remaining, saved, pace: allocated, monthsLeft: months });
    return {
      id: g.id, name: g.name, kind: g.kind, kindLabel: KINDS[g.kind]?.label ?? g.kind, icon: g.icon, priority: g.priority,
      target: toTaka(g.target), targetText: formatBDT(g.target),
      saved: toTaka(saved), savedText: formatBDT(saved), percent: Math.min(100, percent(saved, g.target)),
      remainingText: formatBDT(remaining),
      targetDate: ymd(g.targetDate), targetLabel: fmtMonth(g.targetDate), monthsLeft: months,
      required: toTaka(required), requiredText: formatBDT(required),
      allocated: toTaka(allocated), allocatedText: formatBDT(allocated),
      expectedText: formatBDT(expected),
      status: { key: status, ...STATUS[status] },
      milestones: milestones(saved, g.target),
      lifeEventId: g.lifeEventId,
      // Options when it is not on track: a later date at the pace it gets, a lower target, or a bigger contribution.
      options: status === "AT_RISK" || status === "NOT_FEASIBLE"
        ? [
            opts.extendMonths !== null ? { key: "EXTEND", text: `Move the date to ${fmtMonth(addMonths(t, opts.extendMonths, 1))} at ${formatBDT(allocated)} a month` } : null,
            // A lower target only helps when the goal gets something each month (otherwise it would be "what you have").
            allocated > 0n ? { key: "LOWER", text: `Lower the target to ${formatBDT(opts.lowerTarget)} by ${fmtMonth(g.targetDate)}` } : null,
            { key: "INCREASE", text: `Find ${formatBDT(required - allocated)} more a month (trim discretionary spending in your budget)` },
          ].filter(Boolean)
        : [],
      contributions: g.contributions.slice(-5).reverse().map((c) => ({ id: c.id, label: fmtDay(c.madeOn), amountText: formatBDT(c.amount) })),
    };
  });

  return {
    capacity: { amount: toTaka(cap.amount), text: formatBDT(cap.amount), source: cap.source },
    totalSavedText: formatBDT(sumPaisa(info.map((x) => x.saved))),
    emergencyFund: fund && {
      name: "Emergency fund", savedText: fund.savedText, targetText: fund.targetText, percent: fund.savedPercent,
      monthlyText: fund.monthlyNeededText, readyBy: fund.readyBy,
    },
    waterfall: steps.map((s) => ({
      key: s.key, goalId: s.goalId ?? null, label: s.label,
      need: toTaka(s.need), needText: formatBDT(s.need), allocated: toTaka(s.allocated), allocatedText: formatBDT(s.allocated),
      done: s.key !== "FREE" && s.need === 0n,
    })),
    goals: dto,
    kinds: Object.entries(KINDS).map(([key, v]) => ({ key, ...v })),
  };
}

export async function create(userId: string, input: { name: string; kind: string; target: Paisa; targetDate: string; priority: number; openingSaved?: Paisa; lifeEventId?: string }) {
  const targetDate = parseYmd(input.targetDate);
  if (targetDate <= today()) throw new ApiError(400, "The target date must be in the future");
  const g = await prisma.goal.create({
    data: {
      userId, name: input.name, kind: input.kind, icon: KINDS[input.kind]?.icon ?? "target", target: input.target, targetDate,
      priority: input.priority, openingSaved: input.openingSaved ?? 0n, lifeEventId: input.lifeEventId, createdAt: now(),
    },
  });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { id: g.id, name: g.name };
}

export async function update(userId: string, id: string, patch: { name?: string; kind?: string; target?: Paisa; targetDate?: string; priority?: number }) {
  if (!(await prisma.goal.findFirst({ where: { id, userId } }))) throw notFound("Goal");
  if (patch.targetDate && parseYmd(patch.targetDate) <= today()) throw new ApiError(400, "The target date must be in the future");
  await prisma.goal.update({
    where: { id },
    data: {
      name: patch.name, kind: patch.kind, icon: patch.kind ? KINDS[patch.kind]?.icon : undefined, target: patch.target,
      targetDate: patch.targetDate ? parseYmd(patch.targetDate) : undefined, priority: patch.priority,
    },
  });
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { id };
}

/** Deleting a goal keeps its contributions in the tracker as history. */
export async function remove(userId: string, id: string) {
  const g = await prisma.goal.findFirst({ where: { id, userId } });
  if (!g) throw notFound("Goal");
  await prisma.$transaction([
    prisma.goalContribution.deleteMany({ where: { goalId: id } }),
    prisma.goal.delete({ where: { id } }),
  ]);
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  return { deleted: id, name: g.name };
}

/** Put money towards a goal: it leaves a wallet as a "Goal contribution" expense. Celebrates a new milestone. */
export async function contribute(userId: string, id: string, input: { amount: Paisa; walletId: string; note?: string }) {
  const g = await prisma.goal.findFirst({ where: { id, userId }, include: { contributions: true } });
  if (!g) throw notFound("Goal");
  const before = savedOf(g);
  const category = await tracker.categoryByName(GOAL_CATEGORY);
  const recorded = await tracker.recordTransaction(
    userId,
    { type: "EXPENSE", amount: input.amount, walletId: input.walletId, description: `${g.name} goal`, categoryId: category.id, bucket: "GOALS", note: input.note },
    {
      learn: false,
      afterCreate: async (db, tx) => {
        await db.goalContribution.create({ data: { goalId: g.id, amount: input.amount, madeOn: today(), transactionId: tx.id } });
      },
    },
  );
  const after = before + input.amount;
  const was = milestones(before, g.target).filter((m) => m.reached).length;
  const reached = milestones(after, g.target).filter((m) => m.reached);
  await emit({ name: "plans.changed", userId }); // the money calendar re-syncs Google Calendar
  const celebrate = reached.length > was ? (reached.at(-1)!.percent === 100 ? `You reached your ${g.name} goal!` : `Milestone: ${reached.at(-1)!.percent}% of ${g.name} saved!`) : null;
  return { goalId: g.id, savedText: formatBDT(after), percent: Math.min(100, percent(after, g.target)), celebrate, transaction: recorded.transaction, wallet: recorded.wallet };
}

/** Goals with raw numbers, for the alerts scan, insights and the AI snapshot. */
export async function progress(userId: string) {
  const t = today();
  return (await findGoals(userId)).map((g) => {
    const saved = savedOf(g);
    return {
      id: g.id, name: g.name, target: g.target, saved, targetDate: g.targetDate, priority: g.priority,
      expected: expectedByNow(g.target, dhakaDay(g.createdAt), g.targetDate, t),
      required: requiredMonthly(g.target, saved, monthsLeft(t, g.targetDate)),
    };
  });
}

/** Goals to pick from elsewhere (tax investments, life events). */
export async function options(userId: string) {
  return (await prisma.goal.findMany({ where: { userId }, orderBy: { priority: "asc" }, select: { id: true, name: true } }));
}
