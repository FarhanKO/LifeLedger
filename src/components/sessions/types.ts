// Shapes the session screens receive (the service's own return types; type-only import).
import type * as consultations from "@/server/modules/consultations/service";
import type { sharedSummary } from "@/server/engine/policy/share";

export type Detail = Awaited<ReturnType<typeof consultations.detail>>;
export type Task = Detail["actionPlan"]["tasks"][number];
export type Grant = NonNullable<Detail["grant"]>;
export type Shared = Awaited<ReturnType<typeof sharedSummary>>;
export type Earnings = Awaited<ReturnType<typeof consultations.earningsFor>>;
