"use client";
// The user's side of one session: tick off action-plan tasks, pay through SSLCommerz (bKash, Nagad or card),
// choose what the counsellor may see (ShareGrant: sections + days, extend, revoke) and cancel.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Progress, cx, type Tone } from "@/components/ui/primitives";
import type { Detail, Grant } from "./types";
import { Picker } from "@/components/ui/Picker";

/** Runs an API call, refreshes the server data and keeps the error to show. */
function useAction() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setError(""); setBusy(true);
    try { await fn(); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return { run, error, busy };
}

const ErrorLine = ({ text }: { text: string }) => (text ? <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{text}</p> : null);

export function ActionPlan({ plan, counsellor, editable }: { plan: Detail["actionPlan"]; counsellor: string; editable: boolean }) {
  const { run, error } = useAction();
  return (
    <Card>
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Your action plan</h2><Chip tone="ink">{plan.done} of {plan.total} done</Chip></div>
      <p className="text-xs text-secondary">From {counsellor} · also shown on your dashboard</p>
      <Progress value={plan.percent} className="mt-3" barClass="bg-green" />
      {plan.total === 0 && <p className="mt-3 text-sm text-secondary">Your counsellor adds the action plan during or after the session.</p>}
      <div className="mt-3 space-y-2">
        {plan.tasks.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-inner bg-white p-4">
            <button
              disabled={!editable}
              onClick={() => run(() => api(`/api/tasks/${t.id}`, { method: "PATCH", body: { done: !t.done } }))}
              className={cx("grid size-7 shrink-0 place-items-center rounded-full", t.done ? "bg-green text-white" : "border-2 border-line hover:border-ink")}
              aria-label={t.done ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`}
            >
              {t.done && <Icon name="check" size={15} />}
            </button>
            <div className="min-w-0 flex-1">
              <p className={cx("text-[15px]", t.done && "text-secondary line-through")}>{t.title}</p>
              {!t.done && editable && <TaskProgress taskId={t.id} progress={t.progress} label={t.progressLabel} />}
            </div>
            <Chip tone={t.tone as Tone}>{t.due}</Chip>
          </div>
        ))}
      </div>
      <ErrorLine text={error} />
      <p className="mt-3 text-xs text-secondary">Session notes stay private to your counsellor. Only the action plan is shared with you.</p>
    </Card>
  );
}

/** A small progress slider; saved when released. */
function TaskProgress({ taskId, progress, label }: { taskId: string; progress: number; label: string | null }) {
  const { run } = useAction();
  const [value, setValue] = useState(progress);
  const save = () => value !== progress && run(() => api(`/api/tasks/${taskId}`, { method: "PATCH", body: { progress: value, progressLabel: value === 0 ? "Not started" : `${value}% done` } }));
  return (
    <div className="mt-1.5 flex items-center gap-3">
      <input type="range" min={0} max={100} step={10} value={value} onChange={(e) => setValue(Number(e.target.value))} onPointerUp={save} onKeyUp={save} className="h-1.5 w-28 accent-ink" aria-label="Progress" />
      <span className="text-[11px] text-secondary">{value === progress ? label ?? `${value}%` : `${value}%`}</span>
    </div>
  );
}

const METHODS = [
  { key: "BKASH", label: "bKash", icon: "smartphone" },
  { key: "NAGAD", label: "Nagad", icon: "smartphone" },
  { key: "CARD", label: "Card", icon: "credit-card" },
];

/** Choose bKash / Nagad / card, then go to the SSLCommerz gateway (mock page or sandbox). */
export function PayPanel({ bookingId, feeText, mode }: { bookingId: string; feeText: string; mode: string }) {
  const [method, setMethod] = useState("BKASH");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function pay() {
    setError(""); setBusy(true);
    try {
      const r = await api<{ gatewayUrl: string }>(`/api/bookings/${bookingId}/pay`, { body: { method } });
      window.location.href = r.gatewayUrl; // leave the app for the gateway; it posts back to /api/payments/sslcommerz/return
    } catch (e) {
      setError((e as Error).message); setBusy(false);
    }
  }
  return (
    <div>
      <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
        {METHODS.map((m) => (
          <button key={m.key} type="button" role="radio" aria-checked={method === m.key} onClick={() => setMethod(m.key)} className={cx("grid place-items-center gap-1 rounded-[14px] bg-white py-3 text-xs font-medium", method === m.key && "ring-2 ring-ink")}>
            <Icon name={m.icon} size={17} />{m.label}
          </button>
        ))}
      </div>
      <Button variant="primary" icon={busy ? "loader" : "credit-card"} className="mt-3 w-full" disabled={busy} onClick={pay}>Pay {feeText} with SSLCommerz</Button>
      <ErrorLine text={error} />
      <p className="mt-2 text-[11px] text-secondary">{mode === "sandbox" ? "SSLCommerz sandbox" : "Offline test gateway (mock)"} · confirmed only after SSLCommerz validates the payment · full refund if you cancel 12+ hours before</p>
    </div>
  );
}

/** What the counsellor may see: pick sections + days (new grant), or toggle / extend / revoke an active one. */
export function ShareCard({ bookingId, counsellor, grant, canShare }: { bookingId: string; counsellor: string; grant: Grant | null; canShare: boolean }) {
  const { run, error, busy } = useAction();
  const [picked, setPicked] = useState<string[]>(["cashflow", "budget", "debts", "emergencyFund"]);
  const [days, setDays] = useState(7);
  const first = counsellor.split(" ").at(-1);
  const active = grant?.active;
  const SECTIONS = grant?.sections ?? [
    { key: "cashflow", label: "Cash-flow summary", on: true }, { key: "budget", label: "Budget", on: true }, { key: "debts", label: "Debts", on: true },
    { key: "emergencyFund", label: "Emergency-fund status", on: true }, { key: "simulations", label: "Saved simulations", on: false },
  ];

  if (!active) {
    if (!canShare) return null;
    return (
      <Card>
        <h2 className="text-lg font-semibold">Share with {first}?</h2>
        <p className="text-xs text-secondary">Read-only and time-boxed. Every view is logged, and you can revoke it any time.</p>
        {grant && <p className="mt-2 text-xs text-amber">{grant.revoked ? "You revoked the last access." : `The last access expired on ${grant.expires}.`}</p>}
        <div className="mt-3 space-y-2">
          {SECTIONS.map((s) => (
            <label key={s.key} className="flex items-center justify-between text-[13px]">
              {s.label}
              <input type="checkbox" className="size-4 accent-ink" checked={picked.includes(s.key)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.key] : picked.filter((x) => x !== s.key))} />
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center justify-between text-[13px]">
          For
          <Picker label="Share for" value={days} onChange={(v) => setDays(Number(v))} options={[3, 7, 14, 30].map((d) => ({ value: String(d), label: `${d} days` }))} />
        </label>
        <ErrorLine text={error} />
        <Button variant="primary" size="sm" icon="eye" className="mt-3 w-full" disabled={busy || picked.length === 0} onClick={() => run(() => api(`/api/bookings/${bookingId}/share`, { body: { sections: picked, days } }))}>Share read-only access</Button>
      </Card>
    );
  }
  const patch = (body: object) => run(() => api(`/api/share-grants/${grant.id}`, { method: "PATCH", body }));
  // The switches and buttons stay in view; how often it was viewed and the access log open on hover or click.
  return (
    <ExpandCard hover>
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">What {first} can see</h2><Chip tone="green" dot>{grant.daysLeft} days left</Chip></div>
      <div className="mt-3 space-y-3">
        {grant.sections.map((s) => (
          <button key={s.key} onClick={() => patch({ [s.key]: !s.on })} disabled={busy} className={cx("flex w-full items-center justify-between text-left text-[13px]", !s.on && "text-secondary")} role="switch" aria-checked={s.on}>
            {s.label}
            <span className={cx("flex h-6 w-11 items-center rounded-full p-0.5 transition-colors", s.on ? "justify-end bg-ink" : "bg-line")}><span className="size-5 rounded-full bg-white" /></span>
          </button>
        ))}
      </div>
      <ExpandLink label={`Viewed ${grant.views} times · access log`} hideLabel="Hide the access log" className="mt-3" />
      <WhenOpen>
        <p className="mt-2 flex items-center gap-2 rounded-[12px] bg-white px-3 py-2 text-xs text-nav"><Icon name="eye" size={14} />Read-only · viewed {grant.views} times{grant.lastViewed ? ` · last ${grant.lastViewed}` : ""} · until {grant.expires}</p>
        {grant.log.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-secondary">{grant.log.map((l, i) => <li key={i}>{l.at} — {l.sections}</li>)}</ul>}
      </WhenOpen>
      <ErrorLine text={error} />
      <div className="mt-3 flex gap-2">
        <Button size="sm" icon="x" disabled={busy} onClick={() => confirm(`Revoke ${first}'s access now?`) && patch({ revoke: true })}>Revoke access</Button>
        <Button size="sm" variant="soft" icon="clock" disabled={busy} onClick={() => patch({ extendDays: 7 })}>Extend 7 days</Button>
      </div>
    </ExpandCard>
  );
}

/** Cancel with the 12-hour refund rule (the server decides the refund). */
export function CancelButton({ bookingId, paid }: { bookingId: string; paid: boolean }) {
  const { run, error } = useAction();
  const [note, setNote] = useState("");
  async function cancel() {
    if (!confirm(paid ? "Cancel this session? You get a full refund only if it is 12 or more hours away." : "Cancel this booking?")) return;
    await run(async () => setNote((await api<{ rule: string }>(`/api/bookings/${bookingId}/cancel`, { body: {} })).rule));
  }
  return (
    <>
      <Button variant="ghost" icon="x" onClick={cancel}>Cancel session</Button>
      {(error || note) && <p className={cx("w-full rounded-[12px] px-3 py-2 text-sm", error ? "bg-red-bg text-red" : "bg-green-bg text-green")}>{error || note}</p>}
    </>
  );
}
