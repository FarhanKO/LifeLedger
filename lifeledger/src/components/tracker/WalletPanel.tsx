"use client";
// The accounts inside one wallet card (e.g. Bank → DBBL Bank · Current · ••4021, City Bank · Savings · ••7730): each line
// shows the name, the kind of account, its last digits and what it holds, with Edit and Close.
// Below, a short form adds another wallet of the same kind (POST /api/wallets).
// Close = DELETE /api/wallets/:id: deleted if it has no history, otherwise hidden (it has to be empty first).
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";
import type { Wallet, WalletList } from "./types";

type Group = WalletList["groups"][number];

export function WalletPanel({ group, onEdit, onChanged, onHide }: { group: Group; onEdit: (w: Wallet) => void; onChanged: () => void; onHide: () => void }) {
  const isBank = group.type === "BANK";
  const blank = { name: isBank ? "" : group.name, label: "", mask: "", openingBalance: "" }; // a bank's name is typed in
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      setForm(blank);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    // Empty optional fields are left out.
    const body: Record<string, string> = { name: form.name.trim(), type: group.type, openingBalance: form.openingBalance || "0" };
    if (form.label.trim()) body.label = form.label.trim();
    if (form.mask.trim()) body.mask = form.mask.trim();
    run(() => api("/api/wallets", { body }));
  }

  function close(w: Wallet) {
    if (!confirm(`Close ${w.displayName}? Past entries stay in your history.`)) return;
    run(() => api(`/api/wallets/${w.id}`, { method: "DELETE" }));
  }

  return (
    <section className="mt-3 rounded-[24px] bg-card p-5 sm:rounded-outer">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{group.name} · {group.accounts.length} account{group.accounts.length === 1 ? "" : "s"} · {group.totalText}</h2>
        <button onClick={onHide} className="grid size-9 place-items-center rounded-full bg-white text-ink shadow-sm transition-transform hover:scale-105" aria-label={`Hide ${group.name} accounts`}>
          <Icon name="x" size={18} strokeWidth={2.5} />
        </button>
      </div>

      <ul className="mt-3 space-y-2">
        {group.accounts.length === 0 && <li className="rounded-inner bg-white px-4 py-3 text-[13px] text-secondary">No {group.name.toLowerCase()} account yet — add one below.</li>}
        {group.accounts.map((w) => (
          <li key={w.id} className="flex items-center gap-3 rounded-inner bg-white px-4 py-2.5 text-[13px]">
            {/* Name · kind of account · last digits */}
            <span className="min-w-0 flex-1 truncate">
              <b className="font-semibold">{w.name}</b>
              {w.label && <span className="text-nav"> · {w.label}</span>}
              {w.mask && <span className="text-secondary"> · ••{w.mask}</span>}
            </span>
            <b className="num">{w.balanceText}</b>
            <button onClick={() => onEdit(w)} className="grid size-8 place-items-center rounded-full text-secondary hover:bg-card hover:text-primary" aria-label={`Edit ${w.displayName}`} title="Edit"><Icon name="pencil" size={14} /></button>
            <button onClick={() => close(w)} disabled={busy} className="rounded-full px-2.5 py-1 text-xs font-semibold text-red hover:bg-red-bg disabled:opacity-50">Close</button>
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1fr_0.8fr_1fr_auto]">
        <input className={inputClass} value={form.name} onChange={set("name")} placeholder={isBank ? "Bank name, e.g. City Bank" : "Name"} aria-label="Name" required maxLength={40} />
        <input className={inputClass} value={form.label} onChange={set("label")} placeholder="Label, e.g. Savings" aria-label="Label" maxLength={40} />
        <input className={inputClass} value={form.mask} onChange={set("mask")} placeholder="Last digits" aria-label="Last digits" inputMode="numeric" maxLength={4} />
        <input className={inputClass} value={form.openingBalance} onChange={set("openingBalance")} placeholder="Balance today ৳" aria-label="Balance today" inputMode="decimal" />
        <Button variant="primary" icon="plus" className="col-span-2 sm:col-span-1" disabled={busy}>Add wallet</Button>
      </form>
      {error && <p className="mt-2 rounded-[12px] bg-red-bg px-3 py-2 text-xs text-red">{error}</p>}
    </section>
  );
}
