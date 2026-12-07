// Member 1 · Farhan — the training data for LifeLedger's machine-learning models.
// 1,200 synthetic Bangladeshi households × 24 months (Nov 2024 – Oct 2026) = 28,800 household-months.
// No public dataset has month-by-month budgets of Bangladeshi households, so the households are generated, but their
// averages are calibrated to the real BBS Household Income and Expenditure Survey (HIES) 2022:
//   average monthly household income ৳32,422 (urban ৳45,757, rural ৳26,163), consumption ৳31,500, food = 45.8% of it.
// The generator is deterministic (same seed → same households), so every run and every test sees the same data.
// Amounts here are whole taka (plain numbers); the seed stores them as paisa.

export const HIES_2022 = { income: 32422, urbanIncome: 45757, ruralIncome: 26163, consumption: 31500, foodShare: 0.458 };

/** The 24 months of history, oldest first ("2024-11" … "2026-10"). */
export const DATASET_MONTHS = Array.from({ length: 24 }, (_, i) => {
  const d = new Date(Date.UTC(2024, 10 + i, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
});

/** The months with a big festival (the month most of its spending falls in). */
export const FESTIVALS: Record<string, "EID_FITR" | "EID_ADHA" | "PUJA"> = {
  "2025-03": "EID_FITR", // 31 Mar 2025
  "2025-06": "EID_ADHA", // 7 Jun 2025
  "2025-09": "PUJA", // 28 Sep – 2 Oct 2025
  "2026-03": "EID_FITR", // 20 Mar 2026
  "2026-05": "EID_ADHA", // 27 May 2026
  "2026-10": "PUJA", // 17–21 Oct 2026
  "2027-03": "EID_FITR", // ~10 Mar 2027
  "2027-05": "EID_ADHA", // ~17 May 2027
};

export type IncomeType = "SALARY" | "FREELANCE" | "BUSINESS" | "STUDENT";
export type Area = "Dhaka" | "Chattogram" | "Other city" | "Rural";

export type DatasetMonth = { month: string; income: number; food: number; essentials: number; discretionary: number; debt: number };
export type DatasetHousehold = {
  id: number; area: Area; incomeType: IncomeType; members: number; dependants: number; renting: boolean; hindu: boolean; hasLoan: boolean;
  months: DatasetMonth[];
};

/** Small seeded random-number generator (mulberry32): the same seed always gives the same sequence. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // A normal (bell-curve) number with mean 0 and spread 1 (Box–Muller).
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const pick = <T>(options: [T, number][]) => {
    let u = next();
    for (const [value, p] of options) if ((u -= p) < 0) return value;
    return options[options.length - 1][0];
  };
  return { next, normal, pick, between: (lo: number, hi: number) => lo + (hi - lo) * next() };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Area mix follows the country (about 30% of households are urban); mean incomes give the HIES urban/rural figures.
const AREAS: [Area, number][] = [["Dhaka", 0.18], ["Chattogram", 0.06], ["Other city", 0.06], ["Rural", 0.7]];
const AREA_INCOME: Record<Area, number> = { Dhaka: 52000, Chattogram: 42000, "Other city": 32000, Rural: HIES_2022.ruralIncome };
const URBAN_TYPES: [IncomeType, number][] = [["SALARY", 0.5], ["BUSINESS", 0.25], ["FREELANCE", 0.15], ["STUDENT", 0.1]];
const RURAL_TYPES: [IncomeType, number][] = [["SALARY", 0.25], ["BUSINESS", 0.45], ["FREELANCE", 0.25], ["STUDENT", 0.05]];
const TYPE_INCOME: Record<IncomeType, number> = { SALARY: 1.05, BUSINESS: 1.1, FREELANCE: 0.95, STUDENT: 0.4 };
const INCOME_CV: Record<IncomeType, number> = { SALARY: 0.03, BUSINESS: 0.18, FREELANCE: 0.3, STUDENT: 0.15 }; // month-to-month wobble

/** Share of income spent on consumption: poorer households spend almost all of it, richer ones save more. */
const consumptionShare = (income: number) => clamp(0.95 - 0.16 * Math.log(income / HIES_2022.income), 0.55, 1.08);

/** Generate the households. */
export function generateHouseholds(count = 1200, seed = 471): DatasetHousehold[] {
  const r = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const area = r.pick(AREAS);
    const incomeType = r.pick(area === "Rural" ? RURAL_TYPES : URBAN_TYPES);
    const student = incomeType === "STUDENT";
    const members = student ? 1 + Math.round(r.next()) : clamp(Math.round(4.2 + 1.3 * r.normal()), 2, 8);
    const earners = student || members < 3 || r.next() < 0.7 ? 1 : 2;
    const renting = r.next() < (area === "Rural" ? 0.1 : student ? 0.9 : 0.65);
    const hindu = r.next() < 0.09;
    const hasLoan = r.next() < (student ? 0.05 : 0.35);
    // Log-normal incomes (a long tail of richer households) whose mean is the area's mean income.
    const sigma = 0.5;
    const base = AREA_INCOME[area] * TYPE_INCOME[incomeType] * Math.exp(sigma * r.normal() - (sigma * sigma) / 2);
    const growth = 0.006 + 0.003 * r.normal(); // ≈ 7% a year (wages keep up with inflation)
    const cv = INCOME_CV[incomeType];
    const emi = hasLoan ? Math.round(base * r.between(0.06, 0.2)) : 0;
    const loanEnds = hasLoan ? Math.floor(r.between(6, 40)) : 0; // some loans finish during the two years
    const essentialsShare = clamp(0.78 - 0.12 * Math.log(base / HIES_2022.income) + 0.02 * (members - 4) + (renting ? 0.04 : 0), 0.5, 0.92);
    const foodShare = clamp(HIES_2022.foodShare - 0.09 * Math.log(base / HIES_2022.income) + 0.01 * (members - 4), 0.25, 0.65);
    const followsIncome = incomeType === "SALARY" ? 0.1 : 0.4; // irregular earners spend more when a good month comes
    const myFestival = (m: string) => (FESTIVALS[m] === "PUJA" ? hindu : FESTIVALS[m] !== undefined && !hindu);

    const months = DATASET_MONTHS.map((month, t) => {
      const trendIncome = base * (1 + growth) ** t;
      let income = trendIncome * Math.exp(cv * r.normal() - (cv * cv) / 2);
      const festival = myFestival(month);
      if (festival && incomeType === "SALARY" && r.next() < 0.8) income += 0.6 * trendIncome; // festival bonus (one basic)
      if (festival && incomeType === "BUSINESS") income *= 1.2; // Eid / Puja sales
      const swing = 1 + followsIncome * (income / trendIncome - 1);
      const consumption = consumptionShare(trendIncome) * trendIncome * swing;

      let food = consumption * foodShare;
      let essentials = consumption * essentialsShare;
      let discretionary = consumption - essentials;
      const calendarMonth = Number(month.slice(5));
      if (festival) {
        // Eid-ul-Adha includes the Qurbani animal, so it costs the most.
        const extra = consumption * (FESTIVALS[month] === "EID_ADHA" ? 0.4 : 0.3);
        discretionary += extra * 0.7;
        essentials += extra * 0.3;
        food += extra * 0.3;
      }
      if (myFestival(DATASET_MONTHS[t - 1] ?? "")) discretionary *= 0.85; // tightening after a festival
      if (calendarMonth === 12) discretionary *= 1.05; // winter travel and clothes
      if (calendarMonth === 1 && members - earners > 1) essentials += consumption * 0.05; // school admission and books
      if (r.next() < 0.025) essentials += trendIncome * r.between(0.2, 0.8); // a shock: illness or a repair
      const essNoise = Math.exp(0.05 * r.normal());
      food *= essNoise;
      essentials *= essNoise;
      discretionary *= Math.exp(0.15 * r.normal());
      return {
        month, income: Math.round(income), food: Math.round(food), essentials: Math.round(essentials),
        discretionary: Math.round(Math.max(0, discretionary)), debt: t < loanEnds ? emi : 0,
      };
    });
    return { id: i + 1, area, incomeType, members, dependants: members - earners, renting, hindu, hasLoan, months };
  });
}

/** Spending (needs + wants + loan installments) — the same "spent" as the dashboard. */
export const spentOf = (m: Pick<DatasetMonth, "essentials" | "discretionary" | "debt">) => m.essentials + m.discretionary + m.debt;

/** The last six months as shares of income (what the peer comparison uses). */
export function shareProfile(months: DatasetMonth[]) {
  const last = months.slice(-6);
  const sum = (k: keyof Omit<DatasetMonth, "month">) => last.reduce((a, m) => a + m[k], 0);
  const income = Math.max(1, sum("income"));
  const pct = (v: number) => Math.round((v / income) * 1000) / 10;
  return {
    avgIncome: Math.round(income / last.length),
    essentialsPct: pct(sum("essentials")), discretionaryPct: pct(sum("discretionary")), debtPct: pct(sum("debt")),
    savedPct: pct(income - sum("essentials") - sum("discretionary") - sum("debt")),
  };
}
