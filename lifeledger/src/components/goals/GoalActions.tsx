"use client";
// Savings Goal Planner buttons (Member 2 · Nafis): add a goal, put money towards it, edit it or delete it.
// A contribution is a "Goal contribution" expense in the tracker, so the wallet and cash flow move with it.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Wallet = { id: string; name: string; balanceText: string };
type Kind = { key: string; label: string };
export type GoalForm = { id?: string; name: string; kind: string; target: string; targetDate: string; priority: string; openingSaved?: string };

const PRIORITIES = [["1", "High"], ["2", "Medium"], ["3", "Low"]];

/** Add a new goal, or edit one when `goal` is given. */
export function GoalFormButton({ kinds, goal, minDate }: { kinds: Kind[]; goal?: GoalForm; minDate: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<GoalForm>(goal ?? { name: "", kind: "OTHER", target: "", targetDate: "", priority: "2", openingSaved: "0" });
  const { run, busy, error } = useAction();
  const set = (k: keyof GoalForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { name: form.name, kind: form.kind, target: form.target, targetDate: form.targetDate, priority: Number(form.priority), ...(goal ? {} : { openingSaved: form.openingSaved || "0" }) };
    run(() => (goal ? api(`/api/goals/${goal.id}`, { method: "PATCH", body }) : api("/api/goals", { body })), () => setOpen(false));
  }
  return (
    <>
      {goal ? (
        <button className="grid size-9 place-items-center rounded-[12px] border border-line hover:bg-card" aria-label={`Edit ${goal.name}`} onClick={() => setOpen(true)}><Icon name="pencil" size={15} /></button>
      ) : (
        <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Add a goal</Button>
      )}
      {open && (
        <Modal title={goal ? `Edit ${goal.name}` : "New savings goal"} onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Goal"><input className={inputClass} value={form.name} onChange={set("name")} placeholder="Laptop upgrade" required autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Picker variant="field" label="Type" value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={kinds.map((k) => ({ value: k.key, label: k.label }))} />
              </Field>
              <Field label="Priority">
                <Picker variant="field" label="Priority" value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} options={PRIORITIES.map(([k, v]) => ({ value: k, label: v }))} />
              </Field>
              <Field label="Target (৳)"><input className={inputClass} inputMode="decimal" value={form.target} onChange={set("target")} required /></Field>
              <Field label="By"><input className={inputClass} type="date" min={minDate} value={form.targetDate} onChange={set("targetDate")} required /></Field>
            </div>
            {!goal && <Field label="Already saved for it (৳)" hint="Money put aside before you started tracking."><input className={inputClass} inputMode="decimal" value={form.openingSaved} onChange={set("openingSaved")} /></Field>}
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>{goal ? "Save changes" : "Add goal"}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Put money towards a goal from a wallet; celebrates a milestone (25 / 50 / 75 / 100%). */
export function ContributeButton({ goalId, name, suggested, wallets }: { goalId: string; name: string; suggested: number; wallets: Wallet[] }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(suggested > 0 ? String(suggested) : "");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [done, setDone] = useState<{ text: string; celebrate: string | null } | null>(null);
  const { run, busy, error } = useAction();

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => api<{ savedText: string; percent: number; celebrate: string | null }>(`/api/goals/${goalId}/contribute`, { body: { amount, walletId } }),
      (r) => setDone({ text: `Saved ${r.savedText} (${r.percent}%). It is recorded in Transactions.`, celebrate: r.celebrate }),
    );
  }
  return (
    <>
      <Button size="sm" variant="primary" icon="plus" onClick={() => { setDone(null); setOpen(true); }}>Add money</Button>
      {open && (
        <Modal title={`Add to ${name}`} onClose={() => setOpen(false)}>
          {done ? (
            <>
              {done.celebrate && <p className="mb-3 flex items-center gap-2 rounded-[14px] bg-violet-bg p-4 font-semibold text-violet"><Icon name="trophy" size={20} />{done.celebrate}</p>}
              <Notice tone="green">{done.text}</Notice>
              <Button variant="primary" className="mt-4 w-full" onClick={() => setOpen(false)}>Done</Button>
            </>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></Field>
              <Field label="From wallet">
                <Picker variant="field" label="From wallet" value={walletId} onChange={setWalletId} options={walletOptions(wallets)} />
              </Field>
              <Notice>{error}</Notice>
              <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save</Button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}

export function DeleteGoalButton({ goalId, name }: { goalId: string; name: string }) {
  const { run, error } = useAction();
  return (
    <>
      <button
        className="grid size-9 place-items-center rounded-[12px] border border-line text-red hover:bg-red-bg"
        aria-label={`Delete ${name}`}
        onClick={() => confirm(`Delete the ${name} goal? Money already put aside stays in Transactions.`) && run(() => api(`/api/goals/${goalId}`, { method: "DELETE" }))}
      >
        <Icon name="trash" size={15} />
      </button>
      {error && <Notice className="w-full">{error}</Notice>}
    </>
  );
}
