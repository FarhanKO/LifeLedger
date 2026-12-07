// Shapes the assessment API returns (types only — taken from the service functions).
import type * as onboarding from "@/server/modules/onboarding/service";

export type Assessment = NonNullable<Awaited<ReturnType<typeof onboarding.latest>>>;
export type Answers = Assessment["answers"];
export type Preview = ReturnType<typeof onboarding.preview>;
export type Version = Awaited<ReturnType<typeof onboarding.versions>>[number];
export type Comparison = Awaited<ReturnType<typeof onboarding.compare>>;

/** Section saved by each step, in order. */
export const SECTIONS = ["income", "household", "housing", "obligations", "savings", "debts", "goals"] as const;
export const STEP_NAMES = ["Income & stability", "Household & dependents", "Housing", "Obligations", "Savings & assets", "Debts", "Goals"];
