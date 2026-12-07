// Member 4 · Shifat — Life-Event Financial Planner & Adaptive Re-Planning.
// Event templates (components, ongoing monthly cost) are admin reference data; inflation comes from the tax year.
import { PlanActions, PlanButton } from "@/components/lifeevents/LifeEventPlanner";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Card, Chip, Empty, IconTile, type Tone } from "@/components/ui/primitives";
import { addDays, today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as lifeevents from "@/server/modules/lifeevents/service";

export default async function LifeEventsPage() {
  const user = await pageUser();
  const data = await lifeevents.list(user.id);
  const minDate = ymd(addDays(today(), 1));
  const iconOf = (type: string) => data.templates.find((t) => t.type === type)?.icon ?? "milestone";
  const planned = data.plans.filter((p) => p.status === "PLANNED");
  const past = data.plans.filter((p) => p.status === "HAPPENED");

  return (
    <>
      <TopBar search="Search plans…" initials={initials(user.name)} />
      <PageHeader
        title="Life events"
        subtitle="Plan big moments at today's prices — and re-plan when life changes"
        actions={<PlanButton templates={data.templates} minDate={minDate} />}
      />

      <div className="mt-6 space-y-4">
        {planned.length === 0 && (
          <Card><Empty icon="milestone" text="Planning a wedding, a child, studies abroad or your own home? See what it will really cost and what to save each month." /></Card>
        )}
        {planned.map((p) => {
          const r = p.result!;
          return (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start gap-3">
                <IconTile name={iconOf(p.type)} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-secondary">{p.eventLabel} · in {r.years} years · {p.components.filter((c) => c.included).length} cost items</p>
                </div>
                <Chip tone={r.verdict.tone as Tone} dot>{r.verdict.label}</Chip>
                {p.goalId && <Chip tone="violet">Saved as a goal</Chip>}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <Stat label="At today's prices" value={r.todayCostText} />
                <Stat label={`With ${r.inflationText} inflation`} value={r.futureCostText} />
                <Stat label="Save each month" value={r.monthlyNeededText} />
                <Stat label="Then costs a month" value={r.impact.monthlyCostText} />
              </div>
              {r.options.length > 0 && (
                <ul className="mt-3 space-y-1 text-[13px] text-nav">
                  {r.options.map((o) => o && <li key={o.key} className="flex items-start gap-1.5"><Icon name="lightbulb" size={14} className="mt-0.5 shrink-0 text-amber" />{o.text}</li>)}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <PlanActions plan={p} />
                <PlanButton templates={data.templates} plan={p} minDate={minDate} />
              </div>
            </Card>
          );
        })}

        {past.length > 0 && (
          <Card>
            <h2 className="text-lg font-semibold">Already happened</h2>
            <div className="mt-3 space-y-3">
              {past.map((p) => (
                <div key={p.id} className="rounded-inner bg-white p-4">
                  <p className="flex items-center gap-2 font-semibold"><Icon name={iconOf(p.type)} size={16} />{p.name}<span className="text-xs font-normal text-secondary">· {p.happenedOn}</span></p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {((p.whatChanged ?? []) as { label: string; before: string; after: string }[]).map((c) => (
                      <div key={c.label} className="rounded-[12px] bg-card p-3 text-[13px]">
                        <p className="text-xs text-secondary">{c.label}</p>
                        <p>{c.before && <><span className="text-secondary line-through">{c.before}</span> → </>}<b>{c.after}</b></p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-inner bg-white p-3.5">
      <p className="text-xs text-secondary">{label}</p>
      <p className="num mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}
