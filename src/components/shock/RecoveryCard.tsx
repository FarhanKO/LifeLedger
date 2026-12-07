"use client";
// Recovery Mode: the temporary emergency budget's progress back to pre-shock savings, the weekly
// checklist, and restore (only once savings have recovered) or stop. Also: start from a real event.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Progress, cx } from "@/components/ui/primitives";
import type { Recovery } from "./types";

export function RecoveryCard({ recovery: r }: { recovery: Recovery }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const active = r.status === "ACTIVE";

  async function call(url: string, body?: unknown, method = "POST") {
    setError("");
    try {
      await api(url, { method, body });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!active) {
    return (
      <Card className="mt-6 !py-4">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <Icon name="circle-check" size={18} className="text-green" />
          Recovery Mode {r.status === "RESTORED" ? "ended — savings recovered and your normal plan was restored" : "was stopped"} on {r.endedText} ({r.trigger}).
        </p>
      </Card>
    );
  }
  return (
    <Card hero className="mt-6">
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
          <p className="mt-1 text-[11px] text-secondary">Pre-shock {r.preShockText} · lowest {r.lowestText}</p>
          {r.paused.length > 0 && <p className="mt-2 text-[11px] text-secondary">Paused or trimmed: {r.paused.join(", ")}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" icon="undo" disabled={!r.progress.recovered} onClick={() => call(`/api/recovery/${r.id}/restore`)}>Restore normal plan</Button>
            <Button size="sm" variant="ghost" icon="x" onClick={() => confirm("Stop Recovery Mode now and put the normal plan back?") && call(`/api/recovery/${r.id}/stop`)}>Stop</Button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {r.weeks.filter((w) => w.tasks.length).map((w) => (
            <div key={w.week} className="rounded-inner bg-white p-4">
              <p className="caption">Week {w.week}</p>
              <ul className="mt-2 space-y-2">
                {w.tasks.map((t) => (
                  <li key={t.id}>
                    <button onClick={() => call(`/api/recovery/tasks/${t.id}`, { done: !t.done }, "PATCH")} className="flex w-full items-start gap-2 text-left text-[13px]">
                      <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", t.done ? "border-green bg-green text-white" : "border-muted")}>{t.done && <Icon name="check" size={11} />}</span>
                      <span className={cx(t.done && "text-secondary line-through")}>{t.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      <Button size="sm" icon="alert" href="/emergency-help" className="mt-3">Emergency Help Directory</Button>
    </Card>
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
