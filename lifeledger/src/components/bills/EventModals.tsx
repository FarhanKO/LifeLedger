"use client";
// Big events: create / edit / delete (POST, PATCH, DELETE /api/events) and "Set aside" (POST /api/events/:id/set-aside).
import { useState } from "react";
import { api } from "@/components/api";
import type { Wallet } from "@/components/tracker/types";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button } from "@/components/ui/primitives";
import type { BigEvent } from "./types";

export function EventModal({ event, onClose, onSaved }: { event?: BigEvent; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({
    name: event?.name ?? "",
    shortName: event?.shortName ?? "",
    details: event?.details ?? "",
    eventOn: event?.eventOn ?? "",
    target: event ? String(event.target) : "",
    saved: event ? String(event.saved) : "0",
    reminderDays: event ? event.reminders.map((r) => r.days).join(", ") : "90, 30, 7",
  });
  const [error, setError] = useState("");
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      ...form,
      shortName: form.shortName || undefined,
      details: form.details || undefined,
      reminderDays: form.reminderDays.split(",").map((d) => Number(d.trim())).filter(Boolean),
    };
    try {
      const res = await api<BigEvent>(event ? `/api/events/${event.id}` : "/api/events", { method: event ? "PATCH" : "POST", body });
      onSaved(`${res.name}: ${res.daysLeft} days to go — set aside ${res.perWeekText} a week.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove() {
    if (!event || !confirm(`Delete ${event.name}?`)) return;
    await api(`/api/events/${event.id}`, { method: "DELETE" }).then(() => onSaved(`${event.name} deleted.`)).catch((err) => setError(err.message));
  }

  return (
    <Modal title={event ? "Edit big event" : "New big event"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label="What is it?"><input className={inputClass} value={form.name} onChange={set("name")} placeholder="Cousin's wedding" required /></Field>
          <Field label="Calendar label"><input className={inputClass} value={form.shortName} onChange={set("shortName")} placeholder="Wedding" /></Field>
        </div>
        <Field label="Details"><input className={inputClass} value={form.details} onChange={set("details")} placeholder="gift, clothes, travel" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date"><input type="date" className={inputClass} value={form.eventOn} onChange={set("eventOn")} required /></Field>
          <Field label="Target (৳)"><input className={inputClass} inputMode="decimal" value={form.target} onChange={set("target")} required /></Field>
          <Field label="Saved (৳)"><input className={inputClass} inputMode="decimal" value={form.saved} onChange={set("saved")} /></Field>
        </div>
        <Field label="Remind me (days before)" hint="Reminders also go to Google Calendar"><input className={inputClass} value={form.reminderDays} onChange={set("reminderDays")} /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <div className="flex gap-3 pt-2">
          {event && <Button type="button" variant="danger" icon="trash" onClick={remove}>Delete</Button>}
          <Button variant="primary" className="flex-1" icon="check">{event ? "Save changes" : "Add event"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function SetAsideModal({ event, wallets, onClose, onSaved }: { event: BigEvent; wallets: Wallet[]; onClose: () => void; onSaved: (message: string) => void }) {
  const [amount, setAmount] = useState(event.perWeekText.replace(/[^\d]/g, ""));
  const [walletId, setWalletId] = useState("");
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ event: BigEvent }>(`/api/events/${event.id}/set-aside`, { body: { amount, walletId: walletId || undefined } });
      onSaved(`${res.event.savedText} of ${res.event.targetText} now set aside for ${res.event.name}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title={`Set aside for ${event.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Amount (৳)" hint={`Plan: ${event.perWeekText} a week`}><input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        <Field label="Take it from" hint="Choosing a wallet also records it in Transactions (Goals bucket)">
          <select className={inputClass} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            <option value="">Already saved elsewhere</option>
            {wallets.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.balanceText}</option>)}
          </select>
        </Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" className="w-full" icon="check">Set aside</Button>
      </form>
    </Modal>
  );
}
