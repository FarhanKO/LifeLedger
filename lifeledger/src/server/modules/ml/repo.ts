// Member 1 · Farhan — database access for the ML module (private: only service.ts uses it).
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/infra/db";
import { shareProfile, type DatasetHousehold } from "./dataset";

const paisa = (taka: number) => BigInt(Math.round(taka)) * 100n;
const taka = (p: bigint) => Number(p / 100n);

/** Replace the whole training dataset (households first, then their months in batches). */
export async function replaceDataset(households: DatasetHousehold[]) {
  await prisma.mlHousehold.deleteMany();
  await prisma.mlHousehold.createMany({
    data: households.map((h) => {
      const s = shareProfile(h.months);
      return {
        id: h.id, area: h.area, incomeType: h.incomeType, members: h.members, dependants: h.dependants, renting: h.renting, hindu: h.hindu, hasLoan: h.hasLoan,
        avgIncome: paisa(s.avgIncome), essentialsPct: s.essentialsPct, discretionaryPct: s.discretionaryPct, debtPct: s.debtPct, savedPct: s.savedPct,
      };
    }),
  });
  const months = households.flatMap((h) => h.months.map((m) => ({
    householdId: h.id, month: m.month, income: paisa(m.income), food: paisa(m.food), essentials: paisa(m.essentials), discretionary: paisa(m.discretionary), debt: paisa(m.debt),
  })));
  for (let i = 0; i < months.length; i += 5000) await prisma.mlHouseholdMonth.createMany({ data: months.slice(i, i + 5000) });
  return { households: households.length, months: months.length };
}

/** Every household with its months (oldest first), in taka. */
export async function histories() {
  const [households, months] = await Promise.all([
    prisma.mlHousehold.findMany({ orderBy: { id: "asc" }, select: { id: true, dependants: true } }),
    prisma.mlHouseholdMonth.findMany({ orderBy: [{ householdId: "asc" }, { month: "asc" }] }),
  ]);
  const byId = new Map(households.map((h) => [h.id, { ...h, months: [] as { month: string; income: number; essentials: number; discretionary: number; debt: number }[] }]));
  for (const m of months) byId.get(m.householdId)?.months.push({ month: m.month, income: taka(m.income), essentials: taka(m.essentials), discretionary: taka(m.discretionary), debt: taka(m.debt) });
  return [...byId.values()];
}

/** The per-household profiles the peer comparison searches. */
export async function peerRows() {
  const rows = await prisma.mlHousehold.findMany({
    select: { id: true, area: true, incomeType: true, members: true, dependants: true, avgIncome: true, essentialsPct: true, discretionaryPct: true, debtPct: true, savedPct: true },
  });
  return rows.map((r) => ({ ...r, avgIncome: taka(r.avgIncome) }));
}

/** Monthly income (taka) of the given households, for the "people in your position" income chart. */
export async function peerMonthlyIncome(householdIds: number[]) {
  const rows = await prisma.mlHouseholdMonth.findMany({ where: { householdId: { in: householdIds } }, select: { month: true, income: true } });
  return rows.map((r) => ({ month: r.month, income: taka(r.income) }));
}

export async function datasetSize() {
  const [households, months] = await Promise.all([prisma.mlHousehold.count(), prisma.mlHouseholdMonth.count()]);
  return { households, months };
}

export async function saveModel(name: string, kind: string, weights: object, metrics: object, rows: number, trainedAt: Date) {
  const data = { kind, weights: weights as Prisma.InputJsonValue, metrics: metrics as Prisma.InputJsonValue, rows, trainedAt };
  return prisma.mlModel.upsert({ where: { name }, create: { name, ...data }, update: data });
}

export async function models() {
  return prisma.mlModel.findMany({ orderBy: { name: "asc" } });
}
