// Member 2 · Nafis — Savings Goal Planner. One plan for every goal: the monthly capacity comes from the budget
// (or the average surplus), and the priority waterfall decides what gets money first.
// Simple view: each goal card shows saved / target and its status; the monthly maths and tips open on "Details".
import { ContributeButton, DeleteGoalButton, GoalFormButton } from "@/components/goals/GoalActions";
import { PageHeader } from "@/components/shell/PageHeader";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/components/ui/initials";
import { Button, Card, Chip, Empty, IconTile, Progress, cx, type Tone } from "@/components/ui/primitives";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { ShowMore } from "@/components/ui/Reveal";
import { addDays, today, ymd } from "@/server/core/time";
import { pageUser } from "@/server/engine/policy/auth";
import * as goals from "@/server/modules/goals/service";
import * as tracker from "@/server/modules/tracker/service";

const PRIORITY: Record<number, { label: string; tone: Tone }> = { 1: { label: "High", tone: "red" }, 2: { label: "Medium", tone: "amber" }, 3: { label: "Low", tone: "neutral" } };
const STEP_ICON: Record<string, string> = { STARTER_EF: "shield", HIGH_DEBT: "hand-coins", FULL_EF: "shield-check", GOAL: "target", FREE: "trending-up" };

export default async function GoalsPage() {
  const user = await pageUser();
  const [data, wallets] = await Promise.all([goals.list(user.id), tracker.listWallets(user.id)]);
  const walletOptions = wallets.wallets.map((w) => ({ id: w.id, name: w.name, type: w.type, account: w.account, balanceText: w.balanceText }));
  const minDate = ymd(addDays(today(), 1));

  return (
    <>
      <TopBar search="Search goals…" initials={initials(user.name)} />
      <PageHeader
        title="Savings goals"
        subtitle="One plan for all your goals — and what to fund first"
        actions={<GoalFormButton kinds={data.kinds} minDate={minDate} />}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_384px]">
        <Card hero className="!p-7">
          <p className="caption !text-secondary">You can put aside each month</p>
          <p className="num mt-2 text-[40px] font-bold leading-none">{data.capacity.text}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-nav"><Icon name="info" size={14} />{data.capacity.source}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Mini label="Goals" value={String(data.goals.length)} />
            <Mini label="Saved for goals" value={data.totalSavedText} />
            <Mini label="At risk" value={String(data.goals.filter((g) => g.status.key === "AT_RISK" || g.status.key === "NOT_FEASIBLE").length)} />
          </div>
        </Card>

        {/* The priority waterfall: each step takes what it needs from the monthly capacity, in order. */}
        <Card>
          <h2 className="text-lg font-semibold">What should I fund first?</h2>
          <ShowMore
            className="mt-3 space-y-2.5"
            initial={3}
            noun="more steps"
            items={data.waterfall.map((s, i) => (
              <div key={`${s.key}-${s.goalId ?? i}`}>
                <div className="flex items-center gap-2 text-[13px]">
                  <Icon name={STEP_ICON[s.key]} size={15} className="shrink-0 text-nav" />
                  <span className={cx("min-w-0 flex-1 truncate", s.done && "text-secondary line-through")}>{s.label}</span>
                  <b className="num">{s.allocatedText}</b>
                </div>
                {s.key !== "FREE" && !s.done && <Progress value={s.need > 0 ? (s.allocated / s.need) * 100 : 100} className="mt-1 h-1.5" barClass={s.allocated >= s.need ? "bg-green" : "bg-amber"} />}
              </div>
            ))}
          />
          <p className="mt-3 text-xs text-secondary">Of {data.capacity.text} a month: emergency cushion first, then debt above 15%, then the full fund, then goals by priority and date.</p>
        </Card>
      </div>

      {data.emergencyFund && (
        <Card className="mt-4">
          <div className="flex flex-wrap items-center gap-3">
            <IconTile name="shield" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{data.emergencyFund.name} <Chip tone="ink" className="ml-1">Always first</Chip></p>
              <p className="text-xs text-secondary">{data.emergencyFund.savedText} of {data.emergencyFund.targetText} · {data.emergencyFund.monthlyText} a month · ready by {data.emergencyFund.readyBy}</p>
            </div>
            <Button size="sm" variant="soft" icon="arrow-right" href="/emergency-fund">Open</Button>
          </div>
          <Progress value={data.emergencyFund.percent} className="mt-3" />
        </Card>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {data.goals.length === 0 && (
          <div className="md:col-span-2">
            <Empty icon="target" text="No goals yet. Add one — a laptop, a wedding, Hajj for your parents — and see what it needs each month." />
          </div>
        )}
        {data.goals.map((g) => (
          // The goal, its numbers and bar; pointing at it or a click opens what it needs and how to catch up.
          <ExpandCard key={g.id} hover>
            <div className="flex items-start gap-3">
              <IconTile name={g.icon} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{g.name}</p>
                <p className="text-xs text-secondary">{g.kindLabel} · by {g.targetLabel} · {g.monthsLeft} months left</p>
              </div>
              <Chip tone={g.status.tone as Tone} dot>{g.status.label}</Chip>
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <p><span className="num text-2xl font-bold">{g.savedText}</span><span className="text-sm text-secondary"> of {g.targetText}</span></p>
              <Chip tone={PRIORITY[g.priority].tone}>{PRIORITY[g.priority].label} priority</Chip>
            </div>
            {/* Progress bar with milestone ticks at 25 / 50 / 75%. */}
            <div className="relative mt-3">
              <Progress value={g.percent} className="h-2.5" barClass="bg-violet" />
              {g.milestones.slice(0, 3).map((m) => (
                <span key={m.percent} className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white", m.reached ? "bg-violet" : "bg-line")} style={{ left: `${m.percent}%` }} title={`${m.percent}%`} />
              ))}
            </div>
            <ExpandLink label="Details" hideLabel="Hide details" className="mt-3" />
            <WhenOpen className="pt-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-[12px] bg-white p-3"><p className="text-secondary">Needs a month</p><b className="num text-sm">{g.requiredText}</b></div>
              <div className="rounded-[12px] bg-white p-3"><p className="text-secondary">Your plan gives</p><b className={cx("num text-sm", g.allocated < g.required && "text-amber")}>{g.allocatedText}</b></div>
            </div>
            {g.options.length > 0 && (
              <div className="mt-3 rounded-[12px] bg-amber-bg/60 p-3 text-xs">
                <p className="font-semibold text-amber">Ways to get back on track</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-nav">
                  {g.options.map((o) => o && <li key={o.key}>{o.text}</li>)}
                </ul>
              </div>
            )}
            {g.contributions.length > 0 && (
              <p className="mt-3 text-xs text-secondary">Latest: {g.contributions.map((c) => `${c.amountText} on ${c.label}`).join(" · ")}</p>
            )}
            </WhenOpen>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {g.status.key !== "DONE" && <ContributeButton goalId={g.id} name={g.name} suggested={g.required} wallets={walletOptions} />}
              <GoalFormButton kinds={data.kinds} minDate={minDate} goal={{ id: g.id, name: g.name, kind: g.kind, target: String(g.target), targetDate: g.targetDate, priority: String(g.priority) }} />
              <DeleteGoalButton goalId={g.id} name={g.name} />
              {g.lifeEventId && <Chip tone="violet" className="ml-auto">From a life event</Chip>}
            </div>
          </ExpandCard>
        ))}
      </div>
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] bg-white/70 p-3.5">
      <p className="text-xs text-secondary">{label}</p>
      <p className="num mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}
