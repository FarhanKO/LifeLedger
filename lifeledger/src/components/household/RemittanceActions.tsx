"use client";
// Remittance Yield Tracker + MFS cash-out optimizer (Member 4 · Shifat). The day's market rate comes from the
// ExchangeRate API (cached daily on the server); the yield maths runs on the server (household/rules.ts).
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as householdService from "@/server/modules/household/service";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Wallet = { id: string; name: string; balanceText: string };
type Linkable = { id: string; label: string; walletId: string };
type CashOut = Awaited<ReturnType<typeof householdService.cashOut>>;

const CURRENCIES = ["USD", "EUR", "GBP", "SAR", "AED", "MYR"];
const CHANNELS = [["BANK", "Bank"], ["EXCHANGE_HOUSE", "Exchange house"], ["APP", "App (bKash, Nagad, Wise…)"]];

export function AddRemittanceButton({ wallets, linkable, today }: { wallets: Wallet[]; linkable: Linkable[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ currency: "USD", amount: "", channel: "APP", channelName: "", creditedBdt: "", fees: "0", incentiveCredited: true, receivedOn: today, walletId: wallets[0]?.id ?? "", linkTransactionId: "" });
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  function pickLink(id: string) {
    // Linking an income already in Transactions: use its wallet; nothing is recorded twice.
    const t = linkable.find((l) => l.id === id);
    setForm({ ...form, linkTransactionId: id, walletId: t?.walletId ?? form.walletId });
  }
  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => api("/api/remittances", { body: { ...form, amount: Number(form.amount), linkTransactionId: form.linkTransactionId || undefined } }), () => setOpen(false));
  }
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Add remittance</Button>
      {open && (
        <Modal title="Money received from abroad" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <Field label="Currency"><Picker variant="field" label="Currency" value={form.currency} onChange={(v) => setForm({ ...form, currency: v })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} /></Field>
              <Field label="Amount sent"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="200" required autoFocus /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Channel"><Picker variant="field" label="Channel" value={form.channel} onChange={(v) => setForm({ ...form, channel: v })} options={CHANNELS.map(([k, v]) => ({ value: k, label: v }))} /></Field>
              <Field label="Name"><input className={inputClass} value={form.channelName} onChange={set("channelName")} placeholder="Payoneer" required /></Field>
              <Field label="৳ credited to you"><input className={inputClass} inputMode="decimal" value={form.creditedBdt} onChange={set("creditedBdt")} required /></Field>
              <Field label="Fees (৳)"><input className={inputClass} inputMode="decimal" value={form.fees} onChange={set("fees")} /></Field>
              <Field label="Received on"><input className={inputClass} type="date" max={today} value={form.receivedOn} onChange={set("receivedOn")} /></Field>
              <Field label="Into wallet"><Picker variant="field" label="Into wallet" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} disabled={Boolean(form.linkTransactionId)} options={walletOptions(wallets)} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.incentiveCredited} onChange={(e) => setForm({ ...form, incentiveCredited: e.target.checked })} />The 2.5% government incentive is included</label>
            <Field label="Already in Transactions?" hint="Link it so the income isn't counted twice.">
              <Picker variant="field" label="Already in Transactions?" value={form.linkTransactionId} onChange={pickLink} options={[{ value: "", label: "No — record the income now" }, ...linkable.map((l) => ({ value: l.id, label: l.label }))]} />
            </Field>
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save and compare</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function DeleteRemittance({ id, linked }: { id: string; linked: boolean }) {
  const { run } = useAction();
  const text = linked ? "Delete this remittance? The linked income stays in Transactions." : "Delete this remittance? Its income is removed from Transactions too.";
  return (
    <button className="grid size-8 place-items-center rounded-full text-muted hover:bg-red-bg hover:text-red" aria-label="Delete remittance" onClick={() => confirm(text) && run(() => api(`/api/remittances/${id}`, { method: "DELETE" }))}>
      <Icon name="trash" size={14} />
    </button>
  );
}

/** Cheapest way to cash out an amount from bKash, Nagad or Rocket (admin-maintained fee table). */
export function CashOutCalculator() {
  const [amount, setAmount] = useState("20000");
  const [data, setData] = useState<CashOut | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const n = Number(amount);
    if (!(n > 0)) return;
    const timer = setTimeout(() => {
      setError("");
      api<CashOut>(`/api/cash-out?amount=${n}`).then(setData).catch((e) => setError(e.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [amount]);
  return (
    <div className="mt-4 space-y-3">
      <Field label="Amount to cash out (৳)"><input className={cx(inputClass, "max-w-48")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Notice>{error}</Notice>
      {data && (
        <>
          <p className="rounded-[14px] bg-green-bg p-3 text-sm text-green"><Icon name="lightbulb" size={15} className="mr-1.5 inline" />{data.text}</p>
          <div className="overflow-x-auto rounded-inner bg-white">
            <table className="w-full min-w-[420px] text-left text-[13px]">
              <thead className="text-xs text-secondary"><tr><th className="px-4 py-2.5">Provider</th><th className="px-4 py-2.5">Way</th><th className="px-4 py-2.5 text-right">Fee</th><th className="px-4 py-2.5 text-right">Of amount</th></tr></thead>
              <tbody>
                {data.options.map((o, i) => (
                  <tr key={`${o.provider}-${o.method}`} className="border-t border-line">
                    <td className="px-4 py-2.5 font-medium">{o.provider}{i === 0 && <Chip tone="green" className="ml-2">Cheapest</Chip>}</td>
                    <td className="px-4 py-2.5">{o.methodLabel}{o.pieces > 1 && <span className="text-secondary"> · {o.pieces} withdrawals</span>}</td>
                    <td className="num px-4 py-2.5 text-right">{o.feeText}</td>
                    <td className="px-4 py-2.5 text-right text-secondary">{o.percent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
