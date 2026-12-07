"use client";
// Life-Event Planner & Adaptive Re-Planning (Member 4 · Shifat). Pick an event, adjust its parts at today's prices
// and see the live result from POST /api/life-events/preview (inflation, monthly saving, affordability).
// "It happened" updates the assessment and re-plans the life stage, emergency target and next budget.
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip, Notice, cx, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as lifeService from "@/server/modules/lifeevents/service";

type Data = Awaited<ReturnType<typeof lifeService.list>>;
type Template = Data["templates"][number];
export type Plan = Data["plans"][number];
type Preview = Awaited<ReturnType<typeof lifeService.preview>>;
type Component = { label: string; amount: number; included: boolean };
type Draft = { type: string; name: string; eventDate: string; components: Component[]; monthlyCost: string; inflationPct: string; savedSoFar: string };

/** "Plan an event" or "Edit" (with a saved plan): template picker + editor + live result. */
export function PlanButton({ templates, plan, minDate }: { templates: Template[]; plan?: Plan; minDate: string }) {
  const [open, setOpen] = useState(false);
  const fromPlan = (p: Plan): Draft => ({ type: p.type, name: p.name, eventDate: p.eventDate, components: p.components, monthlyCost: String(p.monthlyCost), inflationPct: String(p.inflationPct), savedSoFar: String(p.savedSoFar) });
  const fromTemplate = (t: Template): Draft => ({ type: t.type, name: t.name, eventDate: "", components: t.components.map((c) => ({ ...c, included: true })), monthlyCost: String(t.monthlyCost), inflationPct: "", savedSoFar: "0" });
  const [draft, setDraft] = useState<Draft | null>(plan ? fromPlan(plan) : null);

  return (
    <>
      {plan ? <Button size="sm" icon="pencil" onClick={() => setOpen(true)}>Edit</Button> : <Button variant="primary" icon="plus" onClick={() => { setDraft(null); setOpen(true); }}>Plan an event</Button>}
      {open && (
        <Modal title={plan ? `Edit ${plan.name}` : draft ? draft.name : "What are you planning?"} onClose={() => setOpen(false)} wide>
          {!draft ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {templates.map((t) => (
                <button key={t.type} onClick={() => setDraft(fromTemplate(t))} className="flex flex-col items-start gap-2 rounded-inner border border-line bg-white p-4 text-left hover:bg-card">
                  <span className="grid size-10 place-items-center rounded-[12px] bg-violet-bg text-violet"><Icon name={t.icon} size={19} /></span>
                  <span className="text-sm font-semibold">{t.name}</span>
                  {t.monthlyCost > 0 && <span className="text-[11px] text-secondary">then {t.monthlyCostText}/month</span>}
                </button>
              ))}
            </div>
          ) : (
            <Editor draft={draft} setDraft={setDraft} planId={plan?.id} minDate={minDate} onDone={() => setOpen(false)} />
          )}
        </Modal>
      )}
    </>
  );
}

function Editor({ draft, setDraft, planId, minDate, onDone }: { draft: Draft; setDraft: (d: Draft) => void; planId?: string; minDate: string; onDone: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const { run, busy, error } = useAction();
  const body = {
    type: draft.type, name: draft.name, eventDate: draft.eventDate, components: draft.components,
    monthlyCost: draft.monthlyCost || "0", savedSoFar: draft.savedSoFar || "0", inflationPct: draft.inflationPct === "" ? undefined : Number(draft.inflationPct),
  };

  // Recalculate shortly after anything changes (needs a date first).
  useEffect(() => {
    if (!draft.eventDate) return;
    const timer = setTimeout(() => {
      api<Preview>("/api/life-events/preview", { body })
        .then((p) => { setPreview(p); setPreviewError(""); if (draft.inflationPct === "") setDraft({ ...draft, inflationPct: String(p.inflationBps / 100) }); })
        .catch((e) => setPreviewError(e.message));
    }, 350);
    return () => clearTimeout(timer);
  }, [JSON.stringify(body)]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPart = (i: number, patch: Partial<Component>) => setDraft({ ...draft, components: draft.components.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  function save() {
    const { type, ...patch } = body;
    run(() => (planId ? api(`/api/life-events/${planId}`, { method: "PATCH", body: patch }) : api("/api/life-events", { body: { type, ...patch } })), onDone);
  }
  const r = preview?.result;

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_300px]">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><input className={inputClass} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
          <Field label="When"><input className={inputClass} type="date" min={minDate} value={draft.eventDate} onChange={(e) => setDraft({ ...draft, eventDate: e.target.value })} required /></Field>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-secondary">Costs at today&apos;s prices (untick what you don&apos;t need)</p>
          <div className="space-y-1.5">
            {draft.components.map((c, i) => (
              <div key={c.label} className="flex items-center gap-2">
                <input type="checkbox" checked={c.included} onChange={(e) => setPart(i, { included: e.target.checked })} aria-label={`Include ${c.label}`} />
                <span className={cx("min-w-0 flex-1 truncate text-sm", !c.included && "text-muted line-through")}>{c.label}</span>
                <input className={cx(inputClass, "!h-9 !w-32 shrink-0 text-right")} inputMode="decimal" value={c.amount} onChange={(e) => setPart(i, { amount: Number(e.target.value) || 0 })} aria-label={`${c.label} amount`} />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Then each month (৳)"><input className={inputClass} inputMode="decimal" value={draft.monthlyCost} onChange={(e) => setDraft({ ...draft, monthlyCost: e.target.value })} /></Field>
          <Field label="Inflation (%)"><input className={inputClass} inputMode="decimal" value={draft.inflationPct} onChange={(e) => setDraft({ ...draft, inflationPct: e.target.value })} /></Field>
          <Field label="Saved so far (৳)"><input className={inputClass} inputMode="decimal" value={draft.savedSoFar} onChange={(e) => setDraft({ ...draft, savedSoFar: e.target.value })} /></Field>
        </div>
      </div>

      <div className="rounded-inner bg-card p-4">
        {!draft.eventDate && <p className="text-sm text-secondary">Pick a date to see what it will cost and whether you can afford it.</p>}
        <Notice>{previewError}</Notice>
        {r && draft.eventDate && (
          <>
            <Chip tone={r.verdict.tone as Tone} dot>{r.verdict.label}</Chip>
            <p className="mt-3 text-xs text-secondary">Today {r.todayCostText} → in {r.years} years at {r.inflationText}</p>
            <p className="num text-2xl font-bold">{r.futureCostText}</p>
            <p className="mt-3 text-xs text-secondary">Save every month for {r.months} months</p>
            <p className="num text-xl font-bold">{r.monthlyNeededText}</p>
            <p className="mt-2 text-xs text-nav">Free in your plan: {r.freeText}/month · could trim {r.flexibleText}</p>
            {r.options.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-nav">{r.options.map((o) => o && <li key={o.key}>{o.text}</li>)}</ul>}
          </>
        )}
        <Notice className="mt-3">{error}</Notice>
        <Button variant="primary" className="mt-4 w-full" icon="check" disabled={busy || !draft.eventDate} onClick={save}>{planId ? "Save changes" : "Save the plan"}</Button>
      </div>
    </div>
  );
}

/** Save as goal · It happened · Delete for one saved plan. */
export function PlanActions({ plan }: { plan: Plan }) {
  const [confirming, setConfirming] = useState(false);
  const [changed, setChanged] = useState<{ label: string; before: string; after: string }[] | null>(null);
  const { run, busy, error } = useAction();
  return (
    <>
      {!plan.goalId && <Button size="sm" variant="soft" icon="target" disabled={busy} onClick={() => run(() => api(`/api/life-events/${plan.id}/goal`, { method: "POST" }))}>Save as goal</Button>}
      <Button size="sm" variant="primary" icon="calendar-heart" onClick={() => setConfirming(true)}>It happened</Button>
      <button className="grid size-9 place-items-center rounded-[12px] border border-line text-red hover:bg-red-bg" aria-label={`Delete ${plan.name}`} onClick={() => confirm(`Delete the ${plan.name} plan?`) && run(() => api(`/api/life-events/${plan.id}`, { method: "DELETE" }))}><Icon name="trash" size={15} /></button>
      {error && <Notice className="w-full">{error}</Notice>}
      {confirming && (
        <Modal title={changed ? "Your plan was updated" : `${plan.name} happened?`} onClose={() => setConfirming(false)}>
          {changed ? (
            <>
              <div className="space-y-2">
                {changed.map((c) => (
                  <div key={c.label} className="rounded-[14px] bg-card p-3 text-sm">
                    <p className="text-xs text-secondary">{c.label}</p>
                    <p>{c.before && <><span className="text-secondary line-through">{c.before}</span> → </>}<b>{c.after}</b></p>
                  </div>
                ))}
              </div>
              <Button variant="primary" className="mt-4 w-full" onClick={() => setConfirming(false)}>Done</Button>
            </>
          ) : (
            <>
              <p className="text-sm text-nav">LifeLedger will update your assessment and re-plan from it:</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                <li>• Essentials rise by {plan.result?.impact.monthlyCostText ?? "—"} to {plan.result?.impact.essentialsAfterText ?? "—"} a month</li>
                {plan.result?.impact.fundTargetNow && <li>• Emergency target {plan.result.impact.fundTargetNow} → about {plan.result.impact.fundTargetAfter}</li>}
                <li>• Your life stage and next month&apos;s budget are recalculated</li>
              </ul>
              <Notice className="mt-3">{error}</Notice>
              <Button variant="primary" className="mt-4 w-full" icon="check" disabled={busy} onClick={() => run(() => api<{ whatChanged: { label: string; before: string; after: string }[] }>(`/api/life-events/${plan.id}/happened`, { body: {} }), (r) => setChanged(r.whatChanged))}>Yes, re-plan everything</Button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
