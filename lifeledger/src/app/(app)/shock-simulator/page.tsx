// 06 · Financial Shock Simulator, Analytical Results & Recovery Planner (Member 3 · Taufiqur Rahman).
// The server loads the saved scenarios, the chosen one's results and Recovery Mode; the builder,
// results and checklist are client components that call the REST API.
import { RecoveryCard, RecoveryHistory } from "@/components/shock/RecoveryCard";
import { ShockView } from "@/components/shock/ShockView";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { initials } from "@/components/ui/initials";
import { Button } from "@/components/ui/primitives";
import { addMonths, fmtMonth, today } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as shock from "@/server/modules/shock/service";

export default async function ShockSimulatorPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await pageUser();
  const { id } = await searchParams;
  const [scenarios, recovery, history] = await Promise.all([shock.list(user.id).catch(() => null), shock.recoveryStatus(user.id).catch(() => null), shock.recoveryHistory(user.id).catch(() => [])]);
  const chosen = scenarios?.find((s) => s.id === id) ?? scenarios?.[0] ?? null;
  const current = chosen ? await shock.get(user.id, chosen.id) : null;
  // Month 1 = next month: "Dec 2026" … "Nov 2027".
  const monthLabels = Array.from({ length: 12 }, (_, m) => fmtMonth(addMonths(today(), m + 1, 1)).replace(/^(\w{3})\w* /, "$1 "));

  return (
    <>
      <TopBar search="Search scenarios…" initials={initials(user.name)} />
      <PageHeader
        title="Shock simulator"
        subtitle={'Test a "what-if" before it happens — projected from your real numbers'}
        actions={<Button icon="chevron-left" href="/emergency-fund">Emergency fund</Button>}
      />
      {scenarios === null ? (
        <p className="mt-6 rounded-inner bg-amber-bg px-4 py-3 text-sm text-amber">Finish your financial assessment first — the simulator starts from your real income, spending and savings.</p>
      ) : (
        <>
          {recovery && <RecoveryCard recovery={recovery} />}
          <ShockView key={current?.scenario.id ?? "new"} scenarios={scenarios} current={current} monthLabels={monthLabels} recoveryActive={recovery?.status === "ACTIVE"} />
          <RecoveryHistory plans={history} />
        </>
      )}
    </>
  );
}
