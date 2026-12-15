"use client";
// Counsellor session workspace: write the action plan, keep private notes, complete the session,
// propose a paid follow-up, and open the user's shared summary (only what they granted; each view logged).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import type { Detail, Shared } from "@/components/sessions/types";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Progress, cx, type Tone } from "@/components/ui/primitives";
import { Picker } from "@/components/ui/Picker";

function useAction() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  async function run(fn: () => Promise<unknown>, done = "") {
    setError(""); setNote("");
    try { await fn(); setNote(done); router.refresh(); } catch (e) { setError((e as Error).message); }
  }
  const message = error ? <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p> : note ? <p className="mt-3 rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{note}</p> : null;
  return { run, message };
}

/** Tasks the user will see on their session page and dashboard. */
export function PlanEditor({ bookingId, plan, editable }: { bookingId: string; plan: Detail["actionPlan"]; editable: boolean }) {
  const { run, message } = useAction();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault();
    await run(() => api(`/api/bookings/${bookingId}/tasks`, { body: { title, dueOn } }));
    setTitle("");
  }
  return (
    <Card>
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Action plan</h2><Chip tone="ink">{plan.done} of {plan.total} done</Chip></div>
      <p className="text-xs text-secondary">The user ticks these off; you see their progress here.</p>
      <Progress value={plan.percent} className="mt-3" barClass="bg-green" />
      <div className="mt-3 space-y-2">
        {plan.tasks.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-inner bg-white p-3">
            <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", t.done ? "bg-green text-white" : "border-2 border-line")}>{t.done && <Icon name="check" size={13} />}</span>
            <span className="min-w-0 flex-1">
              <span className={cx("block text-sm", t.done && "text-secondary line-through")}>{t.title}</span>
              {!t.done && <span className="text-[11px] text-secondary">{t.progressLabel ?? `${t.progress}%`}</span>}
            </span>
            <Chip tone={t.tone as Tone}>{t.due}</Chip>
            {editable && <button onClick={() => confirm(`Remove "${t.title}"?`) && run(() => api(`/api/tasks/${t.id}`, { method: "DELETE" }))} className="grid size-7 place-items-center rounded-full hover:bg-card" aria-label={`Remove ${t.title}`}><Icon name="trash" size={14} /></button>}
          </div>
        ))}
      </div>
      {editable ? (
        <form onSubmit={add} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_150px_auto]">
          <input className={inputClass} placeholder="e.g. Move ৳5,000 to the emergency fund each month" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Task" required minLength={3} />
          <input type="date" className={inputClass} value={dueOn} onChange={(e) => setDueOn(e.target.value)} aria-label="Due date" required />
          <Button variant="primary" icon="plus">Add</Button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-secondary">The action plan opens once the session is confirmed.</p>
      )}
      {message}
    </Card>
  );
}

export function PrivateNotes({ bookingId, initial }: { bookingId: string; initial: string }) {
  const { run, message } = useAction();
  const [text, setText] = useState(initial);
  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="lock" size={16} />Private notes</h2>
      <p className="text-xs text-secondary">Only you see these — never the user.</p>
      <textarea className={cx(inputClass, "mt-3 h-32 py-2.5")} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} aria-label="Private notes" />
      <Button size="sm" className="mt-2" icon="check" disabled={text === initial} onClick={() => run(() => api(`/api/bookings/${bookingId}/notes`, { method: "PATCH", body: { privateNotes: text } }), "Notes saved.")}>Save notes</Button>
      {message}
    </Card>
  );
}

/** Mark held (after it starts) and, once completed, propose a paid follow-up in one of your open slots. */
export function SessionActions({ d, openSlots, feeTaka }: { d: Detail; openSlots: { id: string; label: string }[]; feeTaka: number }) {
  const { run, message } = useAction();
  const [slotId, setSlotId] = useState(openSlots[0]?.id ?? "");
  const [minutes, setMinutes] = useState(30);
  const [fee, setFee] = useState(String(Math.round(feeTaka * 0.8)));
  const [note, setNote] = useState("");
  if (!d.can.complete && !d.can.followUp) return null;
  return (
    <Card hero>
      {d.can.complete && (
        <>
          <h2 className="text-lg font-semibold">Session held?</h2>
          <p className="text-xs text-secondary">Marking it completed lets the user rate it and opens follow-ups.</p>
          <Button variant="primary" size="sm" icon="circle-check" className="mt-3" onClick={() => run(() => api(`/api/bookings/${d.id}/complete`, { body: {} }), "Marked as completed.")}>Mark completed</Button>
        </>
      )}
      {d.can.followUp && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => api(`/api/bookings/${d.id}/follow-up`, { body: { slotId, minutes, fee, note: note || undefined } }), "Follow-up proposed — the user pays to confirm it."); }}>
          <h2 className="text-lg font-semibold">Propose a follow-up</h2>
          <Field label="One of your open slots">
            <Picker variant="field" label="One of your open slots" value={slotId} onChange={setSlotId} options={[...(openSlots.length === 0 ? [{ value: "", label: "No open slots — add availability on your desk" }] : []), ...openSlots.map((s) => ({ value: s.id, label: s.label }))]} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Minutes"><Picker variant="field" label="Minutes" value={minutes} onChange={(v) => setMinutes(Number(v))} options={[30, 45, 60].map((m) => ({ value: String(m), label: `${m} minutes` }))} /></Field>
            <Field label="Fee (৳)"><input className={inputClass} inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
          </div>
          <Field label="Note to the user"><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Check progress on the emergency fund" /></Field>
          <Button variant="primary" size="sm" icon="calendar" className="w-full" disabled={!slotId}>Propose follow-up</Button>
        </form>
      )}
      {message}
    </Card>
  );
}

/** The user's shared finances — loaded on demand, because every view is logged and shown to the user. */
export function SharedSummary({ grant }: { grant: Detail["grant"] }) {
  const [data, setData] = useState<Shared | null>(null);
  const [error, setError] = useState("");
  if (!grant || !grant.active) {
    return (
      <Card>
        <h2 className="text-lg font-semibold">Shared finances</h2>
        <p className="mt-2 text-sm text-secondary">{grant ? (grant.revoked ? "The user revoked access." : `Access expired on ${grant.expires}.`) : "The user hasn't shared anything with you."} You only see what they choose to share, for as long as they choose.</p>
      </Card>
    );
  }
  async function open() {
    setError("");
    try { setData(await api<Shared>(`/api/share-grants/${grant!.id}/summary`)); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Card>
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Shared finances</h2><Chip tone="green" dot>Until {grant.expires}</Chip></div>
      <p className="text-xs text-secondary">Read-only: {grant.sections.filter((s) => s.on).map((s) => s.label).join(", ")}. Each view is logged and shown to the user.</p>
      {!data && <Button size="sm" variant="soft" icon="eye" className="mt-3" onClick={open}>View shared summary</Button>}
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {data && (
        <div className="mt-3 space-y-3 text-[13px]">
          {data.cashflow && (
            <Section title={`Cash flow · ${data.cashflow.month}`}>
              <p>Income <b className="num">{data.cashflow.incomeText}</b> · spent <b className="num">{data.cashflow.spentText}</b> · surplus <b className="num">{data.cashflow.surplusText}</b></p>
              <p className="text-secondary">{data.cashflow.buckets.map((b) => `${b.label} ${b.percent}%`).join(" · ")}</p>
            </Section>
          )}
          {data.budget && (
            <Section title={`Budget · ${data.budget.month} (${data.budget.template})`}>
              <p>Planned <b className="num">{data.budget.plannedText}</b> · spent <b className="num">{data.budget.spentText}</b> · over <b className="num">{data.budget.overText}</b> · daily {data.budget.dailyAllowanceText}</p>
            </Section>
          )}
          {data.debts && (
            <Section title="Debts">
              {data.debts.length === 0 ? <p className="text-secondary">No debts</p> : data.debts.map((x) => <p key={x.name}>{x.name}: <b className="num">{x.balanceText}</b> at {x.ratePct}% · EMI {x.emiText}</p>)}
            </Section>
          )}
          {data.emergencyFund && (
            <Section title="Emergency fund">
              <p>Saved <b className="num">{data.emergencyFund.savedText}</b> of {data.emergencyFund.targetText} ({data.emergencyFund.savedPercent}%) · gap {data.emergencyFund.gapText}</p>
              {data.emergencyFund.score && <p className="text-secondary">Resilience {data.emergencyFund.score}</p>}
            </Section>
          )}
          {data.simulations && (
            <Section title="Saved simulations">
              {data.simulations.length === 0 ? <p className="text-secondary">None saved</p> : data.simulations.map((s) => <p key={s.name}>{s.name} · {s.title}: cash-out {s.cashOut}, lowest {s.lowest}</p>)}
            </Section>
          )}
        </div>
      )}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-inner bg-white p-3"><p className="caption mb-1">{title}</p>{children}</div>;
}
