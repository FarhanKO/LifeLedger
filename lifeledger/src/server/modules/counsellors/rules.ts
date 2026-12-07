// Counsellor directory rules (Member 4 · Shifat). Pure functions, unit-tested.

/** Specialisations a counsellor can list (from the requirement). */
export const SPECIALIZATIONS = ["Debt & rescheduling", "Budgeting", "Family planning", "Freelancer finances", "Tax & investment", "Retirement"] as const;
export const LANGUAGES = ["Bangla", "English"] as const;
export const EMERGENCY_TYPES = ["MEDICAL", "LEGAL", "DEBT", "INSURANCE", "JOB_LOSS"] as const;
export type EmergencyType = (typeof EMERGENCY_TYPES)[number];

const DHAKA_OFFSET_MS = 6 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

/** "19:00" on a Dhaka calendar day (UTC midnight Date) → the real instant (UTC). */
export function dhakaTime(day: Date, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  return new Date(day.getTime() + (h * 60 + m) * 60_000 - DHAKA_OFFSET_MS);
}

/**
 * Concrete slot times for the next `days` days from weekly availability rules,
 * skipping leave days. Weekday 0 = Sunday (weeks start on Sunday).
 */
export function slotStarts(rules: { weekday: number; time: string }[], fromDay: Date, days: number, leaveDays: Set<string>): Date[] {
  const out: Date[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(fromDay.getTime() + i * DAY_MS);
    if (leaveDays.has(day.toISOString().slice(0, 10))) continue;
    for (const r of rules.filter((x) => x.weekday === day.getUTCDay())) out.push(dhakaTime(day, r.time));
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

export type RiskSignals = { dtiPercent: number; fundPercent: number; irregular: boolean; dependents: number };

/** Smart Match: the user's biggest risk decides which specialisation is shown first. */
export function smartMatch(s: RiskSignals | null): { topic: (typeof SPECIALIZATIONS)[number]; reason: string } {
  if (!s) return { topic: "Budgeting", reason: "you haven't finished your financial assessment yet" };
  if (s.dtiPercent >= 30) return { topic: "Debt & rescheduling", reason: `loan payments take ${s.dtiPercent}% of your safe income` };
  if (s.irregular && s.fundPercent < 100) return { topic: "Freelancer finances", reason: `irregular income with an emergency fund at ${s.fundPercent}% of target` };
  if (s.fundPercent < 50) return { topic: "Budgeting", reason: `your emergency fund is only at ${s.fundPercent}% of target` };
  if (s.dependents >= 2) return { topic: "Family planning", reason: `${s.dependents} people depend on your income` };
  return { topic: "Tax & investment", reason: "your safety net is in place — time to grow your savings" };
}

/** One-tap help: which kind of counsellor fits each emergency. */
export function specializationFor(type: EmergencyType): (typeof SPECIALIZATIONS)[number] {
  const map: Record<EmergencyType, (typeof SPECIALIZATIONS)[number]> = {
    MEDICAL: "Budgeting", LEGAL: "Debt & rescheduling", DEBT: "Debt & rescheduling", INSURANCE: "Family planning", JOB_LOSS: "Budgeting",
  };
  return map[type];
}

/** Fill {placeholders} in an admin-written template; unknown ones are left as they are. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

/** Initials for an avatar: "Nusrat Jahan" → "NJ". */
export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}
