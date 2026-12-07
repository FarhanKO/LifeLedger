// Shapes the shock simulator screen receives (the service's own return types; type-only import).
import type * as shock from "@/server/modules/shock/service";
import type { Shock } from "@/server/modules/shock/rules";

export type { Shock };
export type ScenarioSummary = Awaited<ReturnType<typeof shock.list>>[number];
export type Results = Awaited<ReturnType<typeof shock.run>>;
export type Current = Awaited<ReturnType<typeof shock.get>>;
export type Recovery = NonNullable<Awaited<ReturnType<typeof shock.recoveryStatus>>>;
export type Compared = Awaited<ReturnType<typeof shock.compare>>;
