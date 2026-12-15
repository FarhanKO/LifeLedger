// "Your money in 3 steps": the month's budget drawn as a flow.
//   1 Pay yourself first — savings and goals leave on payday (only what the unpaid must-pays can spare),
//   2 Pay what must be paid — rent, bills, EMIs,
//   3 Live on weekly envelopes — the rest, shared into 4 envelopes that never borrow from each other.
// The figures come from budget.moneyFlow (the plan's own lines + this month's transactions).
// MoneyFlowCard is the full diagram on the Budget page; WeekEnvelope is the short panel on the Dashboard.
import { Fragment } from "react";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Progress, cx } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import type { MoneyFlow } from "./types";

type Step = MoneyFlow["steps"][number];
type Envelope = MoneyFlow["envelopes"][number];

// Savings green · must-pays blue · envelopes amber (the app's bucket colours).
const STYLE: Record<string, { bar: string; soft: string; text: string; icon: string }> = {
  save: { bar: "bg-green", soft: "bg-green-bg", text: "text-green", icon: "piggy-bank" },
  must: { bar: "bg-blue", soft: "bg-blue-bg", text: "text-blue", icon: "receipt" },
  envelope: { bar: "bg-amber", soft: "bg-amber-bg", text: "text-amber", icon: "mail" },
};

export function MoneyFlowCard({ flow }: { flow: MoneyFlow }) {
  const envelopeStep = flow.steps[2];
  return (
    <ExpandCard hover className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Your money in 3 steps</h2>
          <p className="text-sm text-secondary simple:hidden">Save first, pay what must be paid, then live on four weekly envelopes.</p>
        </div>
        <Chip tone="ink">{flow.monthLabel} · {flow.totalText}</Chip>
      </div>

      {/* The split of the month's money: one bar, one coloured part per step. */}
      <div className="mt-4 flex h-4 gap-1" role="img" aria-label={flow.steps.map((s) => `${s.title} ${s.share}%`).join(", ")}>
        {flow.steps.map((s) => s.share > 0 && <span key={s.key} className={cx("rounded-full", STYLE[s.key].bar)} style={{ width: `${s.share}%` }} />)}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {flow.steps.map((s, i) => (
          <Fragment key={s.key}>
            {i > 0 && <Icon name="arrow-right" size={18} className="hidden self-center text-muted lg:block" />}
            <StepTile step={s} flow={flow} />
          </Fragment>
        ))}
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-sm font-semibold">Weekly envelopes · {envelopeStep.plannedText}</h3>
          <span className="text-xs text-secondary">Each week spends only its own envelope — no borrowing from the next.</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {flow.envelopes.map((e) => <EnvelopeBox key={e.n} e={e} perDay={e.state === "now" ? flow.current?.perDayText : undefined} />)}
        </div>
        {flow.unusedText && (
          <p className="mt-3 flex items-center gap-2 text-xs text-green"><Icon name="piggy-bank" size={14} />{flow.unusedText} left unused in past weeks — move it to your emergency fund or a goal.</p>
        )}
      </div>
      <ExpandLink label="Progress and what goes in each step" hideLabel="Hide the details" className="mt-3" />
    </ExpandCard>
  );
}

function StepTile({ step: s, flow }: { step: Step; flow: MoneyFlow }) {
  const st = STYLE[s.key];
  return (
    <div className="rounded-inner bg-white p-4">
      <div className="flex items-center gap-2">
        <span className={cx("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white", st.bar)}>{s.no}</span>
        <h3 className="text-sm font-semibold">{s.title}</h3>
      </div>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="num text-2xl font-bold">{s.plannedText}</span>
        <WhenOpen inline className="text-xs text-secondary">{s.share}% of the month</WhenOpen>
      </p>
      {s.key === "save" && !s.complete && <SaveNow flow={flow} />}
      {/* Collapsed: step, title and amount only. Open (hover or click): share, progress and the lines. */}
      <WhenOpen>
        <Progress value={s.donePercent} barClass={st.bar} className="mt-2 !bg-card" />
        <p className="mt-1.5 flex items-center gap-1 text-xs text-nav">
          {s.complete && <Icon name="circle-check" size={13} className={st.text} />}
          {s.complete && s.key !== "envelope" ? `Done · ${s.doneText}` : `${s.doneText} · ${s.leftText} to go`}
        </p>
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
          {s.lines.map((l) => (
            <li key={l.name} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                {l.done ? <Icon name="check" size={12} className={st.text} /> : <span className={cx("size-1.5 shrink-0 rounded-full", st.bar)} />}
                <span className="truncate">{l.name}</span>
              </span>
              <b className="num">{l.plannedText}</b>
            </li>
          ))}
          {s.key === "envelope" && <li className="text-secondary">Any other spending (unplanned) comes out of the envelopes too.</li>}
        </ul>
      </WhenOpen>
    </div>
  );
}

/** Step 1's action: how much can be moved to savings today without touching must-pay money. */
function SaveNow({ flow }: { flow: MoneyFlow }) {
  const s = flow.saveNow;
  return (
    <div className="mt-3 rounded-[14px] bg-green-bg p-3 text-xs text-green">
      {s.amount > 0 ? <p className="font-semibold">Move {s.amountText} to savings today</p> : <p className="font-semibold">Nothing to move yet</p>}
      {s.heldText && <p className="mt-0.5 text-nav">{s.heldText} waits until the {s.mustLeftText} of must-pays is covered.</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon="shield" href="/emergency-fund">Emergency fund</Button>
        <Button size="sm" variant="secondary" icon="target" href="/goals">Goals</Button>
      </div>
    </div>
  );
}

/** One envelope: the fill level is the money still in it; overspent = red; this week has a black ring. */
function EnvelopeBox({ e, perDay }: { e: Envelope; perDay?: string }) {
  const note =
    e.state === "done" ? (e.overText ? "over — not taken from next week" : "left unused")
    : e.state === "now" ? (e.overText ? "over this week" : `left of ${e.plannedText}${perDay ? ` · ${perDay}/day` : ""}`)
    : `waiting · ${e.plannedText}`;
  return (
    <div className={cx("relative h-36 overflow-hidden rounded-[18px] bg-white", e.state === "now" && "ring-2 ring-ink")}>
      <div className={cx("absolute inset-x-0 bottom-0 transition-[height] duration-700", e.overText ? "bg-red-bg" : "bg-amber-bg")} style={{ height: `${e.overText ? 100 : e.fill}%` }} />
      {/* the envelope's flap */}
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-9 w-full text-line" aria-hidden>
        <path d="M0 0 L50 28 L100 0" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative flex h-full flex-col justify-end p-3">
        <p className="caption">Week {e.n} · {e.days}</p>
        <p className={cx("num text-xl font-bold", e.overText && "text-red", e.state === "next" && "text-secondary")}>{e.overText ? `−${e.overText}` : e.leftText}</p>
        <p className="text-[11px] leading-4 text-secondary">{note}</p>
      </div>
    </div>
  );
}

/** Dashboard: this week's envelope first; the 3 steps behind "Show". */
export function WeekEnvelope({ flow }: { flow: MoneyFlow }) {
  const c = flow.current;
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="mail" size={18} />This week&apos;s envelope</h2>
        <Button size="sm" variant="soft" icon="arrow-right" href="/budget">Budget</Button>
      </div>
      <div className="mt-3 grid items-center gap-4 sm:grid-cols-[1fr_auto]">
        <div>
          {c ? (
            <>
              <p className="caption !text-secondary">Week {c.n} · {c.days}</p>
              <p className={cx("num mt-1 text-[32px] font-bold leading-none", c.overText && "text-red")}>{c.overText ? `−${c.overText}` : c.leftText}</p>
              <p className="mt-2 text-sm text-nav">
                {c.overText ? "over this week's envelope. Next week starts with its full envelope — don't borrow from it." : `left · about ${c.perDayText} a day for ${c.daysLeft} days`}
              </p>
            </>
          ) : (
            <p className="text-sm text-secondary">No envelope is open for this month.</p>
          )}
        </div>
        {/* The month's 4 envelopes in miniature */}
        <div className="flex gap-2" aria-label="This month's envelopes">
          {flow.envelopes.map((e) => (
            <div key={e.n} className={cx("relative h-14 w-10 overflow-hidden rounded-[10px] bg-white", e.state === "now" && "ring-2 ring-ink")} title={`Week ${e.n} · ${e.days}: ${e.overText ? `over by ${e.overText}` : `${e.leftText} left of ${e.plannedText}`}`}>
              <div className={cx("absolute inset-x-0 bottom-0", e.overText ? "bg-red" : e.state === "next" ? "bg-amber-bg" : "bg-amber")} style={{ height: `${e.overText ? 100 : e.fill}%` }} />
              <span className="absolute inset-x-0 top-1 text-center text-[10px] font-semibold text-nav">W{e.n}</span>
            </div>
          ))}
        </div>
      </div>
      <Reveal label="Your 3 steps this month" hideLabel="Hide the steps" className="mt-3">
        <div className="space-y-2">
          {flow.steps.map((s) => (
            <div key={s.key} className="flex items-center gap-3 rounded-inner bg-white px-3 py-2.5 text-sm">
              <span className={cx("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white", STYLE[s.key].bar)}>{s.no}</span>
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="hidden text-xs text-secondary sm:inline">{s.complete ? "Done" : `${s.leftText} to go`}</span>
              <b className="num">{s.plannedText}</b>
            </div>
          ))}
          {flow.saveNow.amount > 0 && <p className="text-xs text-green">Pay yourself first: move {flow.saveNow.amountText} to savings today.</p>}
        </div>
      </Reveal>
    </Card>
  );
}
