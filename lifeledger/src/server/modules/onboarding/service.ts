// Member 2 · Nafis — Life-Stage Onboarding & Financial Assessment.
// Each save is a numbered version; the rule-based classifier re-evaluates the life stage every time.
import type { AssessmentSnapshot } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { now } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import * as tracker from "@/server/modules/tracker/service";
import { classify, compare as compareAnswers, dependents, isIrregular, priorities, reEvaluate, snapshot, type Answers } from "./rules";

/** Life stage + Financial Snapshot + top 3 priorities for a set of answers (used live and for saved versions). */
function describe(a: Answers) {
  const c = classify(a);
  const s = snapshot(a);
  return {
    lifeStage: c.lifeStage,
    lifeStageDetail: c.detail,
    snapshot: {
      netWorth: toTaka(s.netWorth), netWorthText: formatBDT(s.netWorth),
      netWorthNote: `Assets ${formatBDT(s.assets)} − debts ${formatBDT(s.liabilities)}`,
      committed: toTaka(s.committed), committedText: formatBDT(s.committed),
      freeCashFlow: toTaka(s.freeCashFlow), freeCashFlowText: formatBDT(s.freeCashFlow),
      safeBaselineText: formatBDT(s.safeBaseline),
      dependents: s.dependents,
      dependencyNote: `${formatBDT(toPaisa(a.household.monthlySupport.toFixed(2)))} = ${s.dependencyPercent}% of baseline`,
      emergencyTarget: { months: s.efMonths, amountText: formatBDT(s.efTarget) },
    },
    priorities: priorities(a),
  };
}

function toDto(row: AssessmentSnapshot) {
  const a = row.answers as Answers;
  return {
    version: row.version,
    status: row.status,
    step: row.step,
    reEvalNote: row.reEvalNote,
    answers: a,
    ...describe(a),
    // The stored classification wins (it is what the rest of the app used for this version).
    lifeStage: row.lifeStage,
    lifeStageDetail: row.lifeStageDetail,
    createdAt: row.createdAt,
    submittedAt: row.submittedAt,
  };
}

async function find(userId: string, version: number) {
  const row = await prisma.assessmentSnapshot.findUnique({ where: { userId_version: { userId, version } } });
  if (!row) throw notFound(`Assessment version ${version}`);
  return row;
}

export async function latest(userId: string) {
  const row = await prisma.assessmentSnapshot.findFirst({ where: { userId }, orderBy: { version: "desc" } });
  if (!row) return null;
  const previous = await prisma.assessmentSnapshot.findFirst({ where: { userId, version: { lt: row.version } }, orderBy: { version: "desc" }, select: { version: true, createdAt: true } });
  return { ...toDto(row), previous };
}

export async function getVersion(userId: string, version: number) {
  return toDto(await find(userId, version));
}

export async function versions(userId: string) {
  const rows = await prisma.assessmentSnapshot.findMany({ where: { userId }, orderBy: { version: "desc" } });
  return rows.map((r) => ({ version: r.version, status: r.status, step: r.step, lifeStage: r.lifeStage, createdAt: r.createdAt, submittedAt: r.submittedAt }));
}

/** Start a new draft version, copying the latest answers. A brand-new user starts from their tracker wallets. */
export async function startDraft(userId: string) {
  const last = await prisma.assessmentSnapshot.findFirst({ where: { userId }, orderBy: { version: "desc" } });
  if (last?.status === "draft") throw new ApiError(409, `Version ${last.version} is still a draft — finish or submit it first`);
  let answers: Answers = (last?.answers as Answers) ?? EMPTY;
  if (!last) {
    const wallets = await tracker.walletTotal(userId);
    answers = { ...EMPTY, savings: { ...EMPTY.savings, wallets: toTaka(wallets.total) } };
  }
  const c = classify(answers);
  const row = await prisma.assessmentSnapshot.create({
    data: { userId, version: (last?.version ?? 0) + 1, status: "draft", step: 1, answers, lifeStage: c.lifeStage, lifeStageDetail: c.detail },
  });
  return toDto(row);
}

/** Save one step: merge the sections, re-run the classifier and explain what changed. */
export async function saveStep(userId: string, version: number, step: number, part: Partial<Answers>) {
  const row = await find(userId, version);
  if (row.status !== "draft") throw new ApiError(409, `Version ${version} is already submitted; start a new version to change it`);
  const answers = { ...(row.answers as Answers), ...part };
  const previous = await prisma.assessmentSnapshot.findFirst({ where: { userId, version: { lt: version } }, orderBy: { version: "desc" } });
  const c = classify(answers);
  const updated = await prisma.assessmentSnapshot.update({
    where: { id: row.id },
    // step = how far the user got, so "Continue" from step 2 moves the wizard to step 3.
    data: { answers, step: Math.min(7, Math.max(row.step, step + 1)), lifeStage: c.lifeStage, lifeStageDetail: c.detail, reEvalNote: reEvaluate((previous?.answers as Answers) ?? null, answers) },
  });
  return toDto(updated);
}

/** Submit: the version becomes final and the user's life stage (used by every other module) is updated. */
export async function submit(userId: string, version: number) {
  const row = await find(userId, version);
  if (row.status !== "draft") throw new ApiError(409, `Version ${version} is already submitted`);
  const [updated] = await prisma.$transaction([
    prisma.assessmentSnapshot.update({ where: { id: row.id }, data: { status: "final", step: 7, submittedAt: now() } }),
    prisma.user.update({ where: { id: userId }, data: { lifeStage: row.lifeStage } }),
  ]);
  return toDto(updated);
}

export async function compare(userId: string, from: number, to: number) {
  const [a, b] = await Promise.all([find(userId, from), find(userId, to)]);
  return { from, to, fromDate: a.createdAt, toDate: b.createdAt, rows: compareAnswers(a.answers as Answers, b.answers as Answers) };
}

/** Preview the classifier without saving anything (the wizard's live snapshot). */
export function preview(answers: Answers) {
  return describe(answers);
}

/** Latest answers, for the budget generator (Nafis's second feature). */
export async function latestAnswers(userId: string): Promise<{ answers: Answers; lifeStage: string } | null> {
  const row = await prisma.assessmentSnapshot.findFirst({ where: { userId }, orderBy: { version: "desc" } });
  return row ? { answers: row.answers as Answers, lifeStage: row.lifeStage } : null;
}

export type PlanningInputs = {
  version: number;
  lifeStage: string;
  essentials: Paisa; // essential monthly expenses
  dependents: number;
  irregular: boolean; // freelance or business income
  incomeType: Answers["income"]["type"];
  committed: Paisa; // rent + support + utilities + other + EMIs
  safeBaseline: Paisa; // lowest month for irregular income, else a typical month
  emis: Paisa;
  debts: { name: string; balance: Paisa; emi: Paisa; ratePct: number }[];
};

/**
 * The detected life stage sets the defaults elsewhere: the emergency-fund target, budget template,
 * shock scenarios and insights all read the user's situation from here (latest version, draft included).
 */
export async function planningInputs(userId: string): Promise<PlanningInputs | null> {
  const row = await prisma.assessmentSnapshot.findFirst({ where: { userId }, orderBy: { version: "desc" } });
  if (!row) return null;
  const a = row.answers as Answers;
  const s = snapshot(a);
  const tk = (n: number) => toPaisa(n.toFixed(2));
  return {
    version: row.version,
    lifeStage: row.lifeStage,
    essentials: tk(a.obligations.essentials),
    dependents: dependents(a),
    irregular: isIrregular(a),
    incomeType: a.income.type,
    committed: s.committed,
    safeBaseline: s.safeBaseline,
    emis: s.emis,
    debts: a.debts.map((d) => ({ name: d.name, balance: tk(d.balance), emi: tk(d.emi), ratePct: d.ratePct })),
  };
}

/** How a life event changes the answers (built by the life-event planner). */
export type LifeEventPatch = {
  marital?: "Married";
  childrenDelta?: number;
  housing?: "RENT" | "OWN";
  incomeType?: "SALARY" | "BUSINESS";
  essentialsDelta?: number; // taka a month
};

/**
 * A life event happened: apply its changes as a new submitted assessment version, so the life stage, emergency
 * target, budget and insights all re-plan from it. An open draft is used (and submitted) instead of a new version.
 */
export async function applyLifeEvent(userId: string, patch: LifeEventPatch, note: string) {
  const last = await prisma.assessmentSnapshot.findFirst({ where: { userId }, orderBy: { version: "desc" } });
  if (!last) throw new ApiError(404, "Finish your financial assessment first");
  const a = structuredClone(last.answers as Answers);
  if (patch.marital) a.household.marital = patch.marital;
  if (patch.childrenDelta) a.household.children += patch.childrenDelta;
  if (patch.housing) a.housing.type = patch.housing;
  if (patch.incomeType) a.income.type = patch.incomeType;
  if (patch.essentialsDelta) a.obligations.essentials += patch.essentialsDelta;
  const c = classify(a);
  const data = { answers: a, status: "final", step: 7, lifeStage: c.lifeStage, lifeStageDetail: c.detail, reEvalNote: note, submittedAt: now() };
  const row = last.status === "draft"
    ? await prisma.assessmentSnapshot.update({ where: { id: last.id }, data })
    : await prisma.assessmentSnapshot.create({ data: { userId, version: last.version + 1, ...data } });
  await prisma.user.update({ where: { id: userId }, data: { lifeStage: c.lifeStage } });
  return { version: row.version, lifeStage: c.lifeStage, previousLifeStage: last.lifeStage, essentials: a.obligations.essentials };
}

const EMPTY: Answers = {
  income: { type: "SALARY", sources: [], lowestMonth: 0, typicalMonth: 0 },
  household: { marital: "Single", parents: 0, children: 0, siblings: 0, monthlySupport: 0, sharesHousehold: false, taxpayer: "GENERAL" },
  housing: { type: "FAMILY", rent: 0, city: "Dhaka" },
  obligations: { essentials: 0, utilities: 0, other: 0 },
  savings: { emergencyFund: 0, wallets: 0, dps: 0, gold: 0, land: 0, other: 0 },
  debts: [],
  goals: [],
};
