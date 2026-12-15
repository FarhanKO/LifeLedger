"use client";
// Add a wallet (POST /api/wallets) or edit / close one (PATCH, DELETE /api/wallets/:id).
import { useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";
import type { Wallet } from "./types";
import { Picker, walletIcon } from "@/components/ui/Picker";

const TYPES = [
  { value: "CASH", label: "Cash in hand" },
  { value: "MOBILE", label: "Mobile wallet (bKash, Nagad…)" },
  { value: "BANK", label: "Bank account" },
];

export function WalletModal({ wallet, onClose, onSaved }: { wallet: Wallet | null; onClose: () => void; onSaved: () => void }) {
  const editing = wallet !== null;
  const [form, setForm] = useState({ name: wallet?.name ?? "", type: wallet?.type ?? "MOBILE", label: "", mask: "", openingBalance: "0" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // Empty optional fields are left out; the server keeps what it has.
      const body: Record<string, string> = { name: form.name };
      if (form.label.trim()) body.label = form.label.trim();
      if (form.mask.trim()) body.mask = form.mask.trim();
      if (editing) await api(`/api/wallets/${wallet.id}`, { method: "PATCH", body });
      else await api("/api/wallets", { body: { ...body, type: form.type, openingBalance: form.openingBalance || "0" } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!wallet || !confirm(`Close ${wallet.displayName}? Past entries stay in your history.`)) return;
    try {
      await api(`/api/wallets/${wallet.id}`, { method: "DELETE" });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title={editing ? `Edit ${wallet.name}` : "Add a wallet"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Name"><input className={inputClass} value={form.name} onChange={set("name")} placeholder="e.g. City Bank" required maxLength={40} /></Field>
        {!editing && (
          <Field label="Type">
            <Picker variant="field" label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v as typeof form.type })}
              options={TYPES.map((t) => ({ value: t.value, label: t.label, icon: walletIcon({ type: t.value, name: t.label }) }))} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Label" hint={editing ? `Now: ${wallet.subtitle}` : undefined}><input className={inputClass} value={form.label} onChange={set("label")} placeholder="e.g. Savings" maxLength={40} /></Field>
          <Field label="Last digits"><input className={inputClass} value={form.mask} onChange={set("mask")} placeholder="e.g. 4021" inputMode="numeric" maxLength={4} /></Field>
        </div>
        {!editing && (
          <Field label="Balance today (৳)" hint="Later entries update it automatically.">
            <input className={inputClass} value={form.openingBalance} onChange={set("openingBalance")} inputMode="decimal" />
          </Field>
        )}
        {editing && <p className="rounded-[12px] bg-card px-3 py-2 text-xs text-secondary">The balance ({wallet.balanceText}) changes only through transactions, so it always matches your history.</p>}
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <div className="flex gap-3 pt-2">
          {editing && <Button type="button" variant="danger" icon="trash" onClick={remove}>Close account</Button>}
          <Button variant="primary" className="flex-1" icon="check" disabled={busy}>{editing ? "Save changes" : "Add wallet"}</Button>
        </div>
      </form>
    </Modal>
  );
}
