"use client";
// Recovery Mode: the temporary emergency budget's progress back to pre-shock savings, the weekly
// checklist, what the plan changed, and restore (once savings have recovered) or turn off & undo.
// Ended plans stay in "Past recovery plans". Also: start from a real event.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandChevron, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Progress, cx } from "@/components/ui/primitives";
import type { Recovery } from "./types";

export function RecoveryCard({ recovery: r }: { recovery: Recovery }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [undoing, setUndoing] = useState(false); // the "turn off and undo" confirmation is open
  const [busy, setBusy] = useState(false);
  const active = r.status === "ACTIVE";

  async function call(url: string, body?: unknown, method = "POST") {
    setError("");
    setBusy(true);
    try {
      await api(url, { method, body });
      setUndoing(false);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!active) {
    return (
      <Card className="mt-6 !py-4">
        <div className="flex items-start gap-2 text-sm">
          <Icon name="circle-check" size={18} className="shrink-0 text-green" />
          <p>
            Recovery Mode {r.status === "RESTORED" ? "ended — savings recovered and your normal plan was restored" : "was turned off and its changes were undone"} on {r.endedText} ({r.trigger}).{" "}
            <a href="#recovery-history" className="font-medium text-blue hover:underline">See what the plan changed</a>
          </p>
        </div>
      </Card>
    );
  }
  return (
    // Progress, the buttons and the checklist stay in view; what the plan changed opens on hover or click.
    <ExpandCard hero hover className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="shield" size={18} />Recovery Mode is on</h2>
          <p className="text-xs text-secondary">{r.trigger} · since {r.startedText} · emergency budget frees {r.freedText}</p>
        </div>
        <Chip tone="ink">{r.tasksDone} of {r.tasksTotal} done</Chip>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
        <div className="rounded-inner bg-white p-4">
          <p className="text-xs text-secondary">Savings now</p>
          <p className="num text-2xl font-bold">{r.currentText}</p>
          <Progress value={r.progress.percent} className="mt-3 !bg-card" barClass="bg-green" />
          <p className="mt-2 text-xs text-nav">{r.message}</p>
          <WhenOpen><p className="mt-1 text-[11px] text-secondary">Pre-shock {r.preShockText} · lowest {r.lowestText}</p></WhenOpen>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" icon="undo" disabled={!r.progress.recovered || busy} onClick={() => call(`/api/recovery/${r.id}/restore`)}>Restore normal plan</Button>
            <Button size="sm" icon="x" disabled={busy} onClick={() => setUndoing(true)}>Turn off &amp; undo</Button>
          </div>
          {undoing && (
            <div className="mt-3 rounded-[12px] border border-line p-3 text-xs">
              <p className="font-semibold">Turn off Recovery Mode?</p>
              <p className="mt-1 text-nav">Everything under “What this plan changed” goes back to its normal amount and paused bills start again. The plan stays in your history.</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="danger" icon="undo" disabled={busy} onClick={() => call(`/api/recovery/${r.id}/stop`)}>{busy ? "Undoing…" : "Yes, undo it"}</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setUndoing(false)}>Keep it on</Button>
              </div>
            </div>
          )}
        </div>
        <div className="min-w-0">
          {r.changes.length > 0 && <ExpandLink label={`What this plan changed (${r.changes.length})`} hideLabel="Hide what changed" className="mb-2" />}
          <WhenOpen className="pb-3"><Changes plan={r} /></WhenOpen>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Checklist plan={r} onToggle={(id, done) => call(`/api/recovery/tasks/${id}`, { done }, "PATCH")} />
          </div>
        </div>
      </div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      <Button size="sm" icon="alert" href="/emergency-help" className="mt-3">Emergency Help Directory</Button>
    </ExpandCard>
  );
}

/** What the plan changed: each budget line or bill, its normal amount → its amount while Recovery Mode is on. */
function Changes({ plan, className }: { plan: Recovery; className?: string }) {
  if (!plan.changes.length) return null;
  return (
    <div className={cx("rounded-inner bg-white p-4", className)}>
      <p className="caption">What this plan changed{plan.budgetMonthText ? ` · ${plan.budgetMonthText} budget` : ""}</p>
      <ul className="mt-2 grid grid-cols-1 gap-x-8 gap-y-1.5 text-[13px] 2xl:grid-cols-2">
        {plan.changes.map((c) => (
          <li key={`${c.where}-${c.name}`} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{c.name} <span className="text-[11px] text-secondary">{c.where}</span></span>
            <span className="num shrink-0 text-xs"><span className="text-secondary line-through">{c.beforeText}</span> → <b className={c.paused ? "text-red" : "text-amber"}>{c.duringText}</b></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The four-week checklist; read-only when no toggle is given (an ended plan). */
function Checklist({ plan, onToggle }: { plan: Recovery; onToggle?: (taskId: string, done: boolean) => void }) {
  return plan.weeks.filter((w) => w.tasks.length).map((w) => (
    <div key={w.week} className="rounded-inner bg-white p-4">
      <p className="caption">Week {w.week}</p>
      <ul className="mt-2 space-y-2">
        {w.tasks.map((t) => (
          <li key={t.id}>
            <button disabled={!onToggle} onClick={() => onToggle?.(t.id, !t.done)} className="flex w-full items-start gap-2 text-left text-[13px] disabled:cursor-default">
              <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", t.done ? "border-green bg-green text-white" : "border-muted")}>{t.done && <Icon name="check" size={11} />}</span>
              <span className={cx(t.done && "text-secondary line-through")}>{t.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** Past recovery plans (restored or turned off): what each one changed and how far the checklist got. */
export function RecoveryHistory({ plans }: { plans: Recovery[] }) {
  if (!plans.length) return null;
  return (
    <div id="recovery-history" className="scroll-mt-24">
    <Card className="mt-6">
      <h2 className="text-lg font-semibold">Past recovery plans</h2>
      <p className="text-xs text-secondary">Plans you activated before. Their changes were put back when each one ended.</p>
      <div className="mt-4 space-y-3">
        {plans.map((p) => (
          <ExpandCard key={p.id} as="div" bare hover className="rounded-inner bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Icon name="shield" size={16} />
              <b className="flex-1">{p.trigger}</b>
              <span className="text-xs text-secondary">{p.startedText} – {p.endedText}</span>
              <Chip tone={p.status === "RESTORED" ? "green" : "neutral"}>{p.statusText}</Chip>
              <ExpandChevron label="what this plan changed" />
            </div>
            <WhenOpen>
            <p className="mt-3 text-xs text-nav">Freed {p.freedText} · savings {p.preShockText} when it started, lowest {p.lowestText} · checklist {p.tasksDone} of {p.tasksTotal} done</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Changes plan={p} className="!bg-card sm:col-span-2" />
              <Checklist plan={p} />
            </div>
            </WhenOpen>
          </ExpandCard>
        ))}
      </div>
    </Card>
    </div>
  );
}

/** "Something already happened": start Recovery Mode from a real event, without a scenario. */
export function RealEvent() {
  const router = useRouter();
  const [error, setError] = useState("");
  const events = [["JOB_LOSS", "I lost my job"], ["INCOME_CUT", "My income dropped"], ["MEDICAL", "Medical emergency"], ["REPAIR", "Big repair"], ["DEPENDENT", "New dependent"]];
  async function start(event: string) {
    if (!confirm("Start Recovery Mode now? Tier 3 spending in your budget is cut and Tier 3 bills are paused until your savings recover.")) return;
    try {
      await api("/api/recovery", { body: { event } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Card className="!py-4">
      <p className="text-sm font-semibold">Already happened?</p>
      <p className="text-xs text-secondary">Start Recovery Mode from a real event.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {events.map(([key, label]) => <button key={key} onClick={() => start(key)} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium hover:bg-active">{label}</button>)}
      </div>
      {error && <p className="mt-2 text-xs text-red">{error}</p>}
    </Card>
  );
}
