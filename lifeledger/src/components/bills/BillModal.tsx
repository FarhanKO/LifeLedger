"use client";
// Add / edit / pause / delete a recurring bill (POST, PATCH, DELETE /api/bills).
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import type { Category, Wallet } from "@/components/tracker/types";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";
import type { Bill } from "./types";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Props = { billId?: string; wallets: Wallet[]; categories: Category[]; onClose: () => void; onSaved: (message: string) => void };

const EMPTY = { name: "", shortName: "", amount: "", frequency: "MONTHLY", dueDay: "1", walletId: "", categoryId: "", note: "" };

export function BillModal({ billId, wallets, categories, onClose, onSaved }: Props) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [form, setForm] = useState({ ...EMPTY, walletId: wallets[0]?.id ?? "", categoryId: categories.find((c) => c.name === "Utilities")?.id ?? categories[0]?.id ?? "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Editing: load the bill from GET /api/bills.
  useEffect(() => {
    if (!billId) return;
    api<Bill[]>("/api/bills").then((all) => {
      const found = all.find((b) => b.id === billId);
      if (!found) return setError("Bill not found");
      setBill(found);
      setForm({
        name: found.name, shortName: found.shortName, amount: String(found.amount), frequency: found.frequency, dueDay: String(found.dueDay),
        walletId: found.wallet.id, categoryId: found.category.id, note: found.note ?? "",
      });
    }).catch((err) => setError(err.message));
  }, [billId]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = { ...form, dueDay: Number(form.dueDay), shortName: form.shortName || undefined, note: form.note || undefined };
    try {
      const res = await api<{ bill: { name: string }; calendar: { synced: boolean } }>(billId ? `/api/bills/${billId}` : "/api/bills", { method: billId ? "PATCH" : "POST", body });
      onSaved(`${res.bill.name} ${billId ? "updated" : "added"}${res.calendar.synced ? " and synced to Google Calendar" : ""}.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!bill || !confirm(`Delete ${bill.name}? Its Google Calendar event is removed too. Past payments stay in Transactions.`)) return;
    try {
      await api(`/api/bills/${bill.id}`, { method: "DELETE" });
      onSaved(`${bill.name} deleted.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function togglePause() {
    if (!bill) return;
    try {
      await api(`/api/bills/${bill.id}`, { method: "PATCH", body: { active: !bill.active } });
      onSaved(`${bill.name} ${bill.active ? "paused" : "resumed"}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title={billId ? "Edit bill" : "Add a recurring bill"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label="Name"><input className={inputClass} value={form.name} onChange={set("name")} placeholder="DESCO electricity" required /></Field>
          <Field label="Calendar label"><input className={inputClass} value={form.shortName} onChange={set("shortName")} placeholder="DESCO" /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} required /></Field>
          <Field label="Repeats">
            <Picker variant="field" label="Repeats" value={form.frequency} onChange={(v) => setForm({ ...form, frequency: v })} options={[{ value: "MONTHLY", label: "Monthly" }, { value: "QUARTERLY", label: "Quarterly" }, { value: "YEARLY", label: "Yearly" }]} />
          </Field>
          <Field label="Due day"><input className={inputClass} type="number" min={1} max={31} value={form.dueDay} onChange={set("dueDay")} required /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pay from">
            <Picker variant="field" label="Pay from" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={walletOptions(wallets)} />
          </Field>
          <Field label="Category">
            <Picker variant="field" label="Category" value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })} options={categories.map((c) => ({ value: c.id, label: c.name, icon: c.icon }))} />
          </Field>
        </div>
        <Field label="Note"><input className={inputClass} value={form.note} onChange={set("note")} placeholder="e.g. Quarterly premium" /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <div className="flex flex-wrap gap-3 pt-2">
          {bill && <Button type="button" variant="danger" icon="trash" onClick={remove}>Delete</Button>}
          {bill && <Button type="button" onClick={togglePause}>{bill.active ? "Pause" : "Resume"}</Button>}
          <Button variant="primary" className="flex-1" icon="check" disabled={busy}>{billId ? "Save changes" : "Add bill"}</Button>
        </div>
      </form>
    </Modal>
  );
}
