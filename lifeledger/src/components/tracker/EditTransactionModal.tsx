"use client";
// Edit or delete one transaction: PATCH / DELETE /api/transactions/:id.
import { useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";
import { BUCKETS, METHODS, type Category, type Transaction, type Wallet } from "./types";
import { Picker, walletOptions } from "@/components/ui/Picker";

export function EditTransactionModal({ tx, wallets, categories, onClose, onSaved }: { tx: Transaction; wallets: Wallet[]; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    description: tx.description,
    amount: String(tx.amount),
    date: tx.date,
    walletId: tx.wallet.id,
    categoryId: tx.category.id,
    bucket: tx.bucket ?? "",
    method: tx.method as string,
    note: tx.note ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      // Send only what changed, so the server can tell a category correction apart.
      const patch: Record<string, string> = {};
      if (form.description !== tx.description) patch.description = form.description;
      if (form.amount !== String(tx.amount)) patch.amount = form.amount;
      if (form.date !== tx.date) patch.date = form.date;
      if (form.walletId !== tx.wallet.id) patch.walletId = form.walletId;
      if (form.categoryId !== tx.category.id) patch.categoryId = form.categoryId;
      if (form.bucket && form.bucket !== tx.bucket) patch.bucket = form.bucket;
      if (form.method !== tx.method) patch.method = form.method;
      if (form.note !== (tx.note ?? "")) patch.note = form.note;
      if (Object.keys(patch).length === 0) return onClose();
      await api(`/api/transactions/${tx.id}`, { method: "PATCH", body: patch });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${tx.description}" (${tx.amountText})? The money goes back to ${tx.wallet.name}.`)) return;
    try {
      await api(`/api/transactions/${tx.id}`, { method: "DELETE" });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title="Edit transaction" onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Description"><input className={inputClass} value={form.description} onChange={set("description")} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} required /></Field>
          <Field label="Date"><input type="date" className={inputClass} value={form.date} onChange={set("date")} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" hint={tx.autoCategorized ? "Auto-categorized — changing it teaches the rule" : undefined}>
            <Picker variant="field" label="Category" value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })}
              options={categories.filter((c) => c.kind === tx.type).map((c) => ({ value: c.id, label: c.name, icon: c.icon }))} />
          </Field>
          <Field label="Wallet">
            <Picker variant="field" label="Wallet" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={walletOptions(wallets)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {tx.type === "EXPENSE" && (
            <Field label="Bucket">
              <Picker variant="field" label="Bucket" value={form.bucket} onChange={(v) => setForm({ ...form, bucket: v })} options={BUCKETS.map((b) => ({ value: b.value, label: b.label }))} />
            </Field>
          )}
          <Field label="Payment method">
            <Picker variant="field" label="Payment method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={METHODS.map((m) => ({ value: m.value, label: m.label }))} />
          </Field>
        </div>
        <Field label="Note"><input className={inputClass} value={form.note} onChange={set("note")} placeholder="Optional" /></Field>
        {tx.billId && <p className="rounded-[12px] bg-blue-bg px-3 py-2 text-xs text-blue">This entry came from paying a bill. Deleting it marks that bill unpaid again.</p>}
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <div className="flex gap-3 pt-2">
          <Button type="button" variant="danger" icon="trash" onClick={remove}>Delete</Button>
          <Button variant="primary" className="flex-1" icon="check" disabled={busy}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
