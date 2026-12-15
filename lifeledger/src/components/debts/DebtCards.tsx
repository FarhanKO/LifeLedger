"use client";
// Formal debts (Member 1 · Farhan): add a debt, pay the installment or an extra amount, see the schedule, edit, delete.
// Installments are paid through the Payment Calendar, so the bill, the wallet and the debt balance move together.
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { ExpandCard, WhenOpen } from "@/components/ui/ExpandCard";
import { Button, Chip, Empty, IconTile, Notice, Progress, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as debtService from "@/server/modules/debt/service";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Debt = Awaited<ReturnType<typeof debtService.list>>["debts"][number];
type Schedule = Awaited<ReturnType<typeof debtService.schedule>>;
export type WalletOption = { id: string; name: string; balanceText: string };
export type BillOption = { id: string; name: string; amountText: string };

const KINDS = [
  { key: "PERSONAL_LOAN", label: "Personal loan", icon: "landmark" },
  { key: "CREDIT_CARD", label: "Credit card", icon: "credit-card" },
  { key: "EDUCATION", label: "Education loan", icon: "graduation-cap" },
  { key: "HOME", label: "Home loan", icon: "house" },
  { key: "BNPL", label: "Buy now, pay later", icon: "shopping-bag" },
  { key: "OTHER", label: "Other", icon: "wallet" },
];
const kindOf = (k: string) => KINDS.find((x) => x.key === k) ?? KINDS[5];

export function DebtCards({ debts, wallets }: { debts: Debt[]; wallets: WalletOption[] }) {
  const [paying, setPaying] = useState<{ debt: Debt; extra: boolean } | null>(null);
  const [schedule, setSchedule] = useState<Debt | null>(null);
  const [editing, setEditing] = useState<Debt | null>(null);
  const { run, error } = useAction();

  if (!debts.length) return <Empty icon="landmark" text="No loans or cards yet. Add one to see your payoff date, interest and the fastest way out." />;
  return (
    <>
      <Notice>{error}</Notice>
      <div className="grid gap-3 md:grid-cols-2">
        {debts.map((d) => (
          // Lender, next date, name, what is left, the bar and the three pay buttons; pointing at it or a click opens
          // the loan type and rate, the installment, how much is repaid, and Edit / Delete.
          <ExpandCard key={d.id} as="div" bare hover className={cx("rounded-inner bg-white p-4", d.closed && "opacity-70")}>
            <div className="flex items-start gap-3">
              <IconTile name={kindOf(d.kind).icon} className="!bg-card" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-secondary">{d.lender}</p>
                <p className="truncate font-semibold">{d.name}</p>
                <WhenOpen><p className="text-xs text-secondary">{kindOf(d.kind).label} · {d.rateText} a year</p></WhenOpen>
              </div>
              {d.closed ? <Chip tone="green" dot>Paid off</Chip> : d.nextDue && <Chip tone={d.nextDue.status === "OVERDUE" ? "red" : "neutral"} className="!bg-card">Next {d.nextDue.label}</Chip>}
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <div>
                <WhenOpen><p className="text-xs text-secondary">Left to pay</p></WhenOpen>
                <p className="num text-2xl font-bold">{d.balanceText}</p>
              </div>
              <WhenOpen inline className="text-right text-xs text-secondary">{d.installmentText} / month<br />of {d.principalText} borrowed</WhenOpen>
            </div>
            <Progress value={d.paidPercent} className="mt-3 !bg-card" barClass="bg-green" />
            <WhenOpen>
              <p className="mt-2 text-xs text-nav">
                {d.paidPercent}% repaid · {d.payoff.months === null ? d.payoff.label : `debt-free by ${d.payoff.label} · ${d.payoff.interestText} interest still to pay`}
              </p>
            </WhenOpen>
            {!d.closed && (
              <div className="mt-4 flex flex-wrap gap-2">
                {d.billId && <Button size="sm" variant="primary" icon="check" onClick={() => setPaying({ debt: d, extra: false })}>Pay installment</Button>}
                <Button size="sm" variant="soft" icon="plus" onClick={() => setPaying({ debt: d, extra: true })}>Pay extra</Button>
                <Button size="sm" icon="list-checks" onClick={() => setSchedule(d)}>Schedule</Button>
                <WhenOpen inline className="flex gap-2">
                <button className="grid size-9 place-items-center rounded-[12px] border border-line hover:bg-card" aria-label={`Edit ${d.name}`} onClick={() => setEditing(d)}><Icon name="pencil" size={15} /></button>
                <button
                  className="grid size-9 place-items-center rounded-[12px] border border-line text-red hover:bg-red-bg"
                  aria-label={`Delete ${d.name}`}
                  onClick={() => confirm(`Remove ${d.name}? Its payments stay in Transactions and the installment bill is paused.`) && run(() => api(`/api/debts/${d.id}`, { method: "DELETE" }))}
                >
                  <Icon name="trash" size={15} />
                </button>
                </WhenOpen>
              </div>
            )}
            {d.payments.length > 0 && (
              <WhenOpen>
              <details className="mt-3 text-xs">
                <summary className="cursor-pointer text-secondary">Latest payments</summary>
                <ul className="mt-2 space-y-1">
                  {d.payments.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2"><span>{p.label}{p.extra && " · extra"}</span><span className="text-secondary">{p.amountText} = {p.principalText} principal + {p.interestText} interest</span></li>
                  ))}
                </ul>
              </details>
              </WhenOpen>
            )}
          </ExpandCard>
        ))}
      </div>
      {paying && <PayModal debt={paying.debt} extra={paying.extra} wallets={wallets} onClose={() => setPaying(null)} />}
      {schedule && <ScheduleModal debt={schedule} onClose={() => setSchedule(null)} />}
      {editing && <EditModal debt={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function PayModal({ debt, extra, wallets, onClose }: { debt: Debt; extra: boolean; wallets: WalletOption[]; onClose: () => void }) {
  const [amount, setAmount] = useState(extra ? "2000" : String(debt.installment));
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [done, setDone] = useState("");
  const { run, busy, error } = useAction();

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => api<{ debt: Debt; paidOff: boolean }>(`/api/debts/${debt.id}/pay`, { body: { extra, amount, walletId } }),
      (r) => setDone(r.paidOff ? `${debt.name} is fully paid off! The installment is paused in your calendar.` : `Paid. ${r.debt.balanceText} left — debt-free by ${r.debt.payoff.label}. It is recorded in Transactions.`),
    );
  }
  return (
    <Modal title={extra ? `Extra payment · ${debt.name}` : `Pay installment · ${debt.name}`} onClose={onClose}>
      {done ? (
        <>
          <Notice tone="green">{done}</Notice>
          <Button variant="primary" className="mt-4 w-full" onClick={onClose}>Done</Button>
        </>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <Field label="Amount (৳)" hint={extra ? "An extra payment goes straight to the principal, so every later month charges less interest." : "Marks this month's installment paid in the Payment Calendar."}>
            <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </Field>
          <Field label="From wallet">
            <Picker variant="field" label="From wallet" value={walletId} onChange={setWalletId} options={walletOptions(wallets)} />
          </Field>
          <Notice>{error}</Notice>
          <Button variant="primary" className="w-full" icon="check" disabled={busy}>Pay {amount ? `৳${amount}` : ""}</Button>
        </form>
      )}
    </Modal>
  );
}

function ScheduleModal({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const [data, setData] = useState<Schedule | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Schedule>(`/api/debts/${debt.id}/schedule`).then(setData).catch((e) => setError(e.message));
  }, [debt.id]);
  return (
    <Modal title={`Repayment schedule · ${debt.name}`} onClose={onClose} wide>
      <Notice>{error}</Notice>
      {!data && !error && <p className="text-sm text-secondary">Loading…</p>}
      {data && (
        <>
          <p className="text-sm text-nav">{data.debt.balanceText} at {data.debt.rateText}, paying {data.debt.installmentText} a month: {data.paysOff ? `${data.months} more payments and ${data.totalInterestText} of interest.` : "the installment doesn't cover the interest — it never pays off."}</p>
          <div className="mt-4 max-h-[55vh] overflow-auto rounded-inner border border-line">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-card text-xs text-secondary">
                <tr><th className="px-3 py-2">Due</th><th className="px-3 py-2 text-right">Payment</th><th className="px-3 py-2 text-right">Interest</th><th className="px-3 py-2 text-right">Principal</th><th className="px-3 py-2 text-right">Balance after</th></tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.month} className="border-t border-line">
                    <td className="px-3 py-2">{r.dueLabel} {r.year}</td>
                    <td className="num px-3 py-2 text-right">{r.paymentText}</td>
                    <td className="num px-3 py-2 text-right text-red">{r.interestText}</td>
                    <td className="num px-3 py-2 text-right">{r.principalText}</td>
                    <td className="num px-3 py-2 text-right font-semibold">{r.balanceText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}

function EditModal({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const [form, setForm] = useState({ name: debt.name, lender: debt.lender, ratePct: String(debt.ratePct), installment: String(debt.installment) });
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => api(`/api/debts/${debt.id}`, { method: "PATCH", body: { ...form, ratePct: Number(form.ratePct) } }), onClose);
  }
  return (
    <Modal title={`Edit ${debt.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Name"><input className={inputClass} value={form.name} onChange={set("name")} required /></Field>
        <Field label="Lender"><input className={inputClass} value={form.lender} onChange={set("lender")} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Interest (% a year)"><input className={inputClass} inputMode="decimal" value={form.ratePct} onChange={set("ratePct")} required /></Field>
          <Field label="Installment (৳)"><input className={inputClass} inputMode="decimal" value={form.installment} onChange={set("installment")} required /></Field>
        </div>
        <p className="text-xs text-secondary">A new installment also updates the bill in your Payment Calendar.</p>
        <Notice>{error}</Notice>
        <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save changes</Button>
      </form>
    </Modal>
  );
}

/** "Add a debt" button + form. The installment becomes a monthly bill, or links one already in the calendar. */
export function AddDebtButton({ wallets, bills }: { wallets: WalletOption[]; bills: BillOption[] }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", kind: "PERSONAL_LOAN", lender: "", principal: "", balance: "", ratePct: "", installment: "", tenureMonths: "12", dueDay: "15", walletId: wallets[0]?.id ?? "", linkBillId: "" });
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...form, ratePct: Number(form.ratePct), tenureMonths: Number(form.tenureMonths), dueDay: Number(form.dueDay), linkBillId: form.linkBillId || undefined };
    run(() => api("/api/debts", { body }), () => setOpen(false));
  }
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Add a debt</Button>
      {open && (
        <Modal title="Add a loan or card" onClose={() => setOpen(false)} wide>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input className={inputClass} value={form.name} onChange={set("name")} placeholder="Laptop loan" required autoFocus /></Field>
            <Field label="Type">
              <Picker variant="field" label="Type" value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={KINDS.map((k) => ({ value: k.key, label: k.label }))} />
            </Field>
            <Field label="Lender"><input className={inputClass} value={form.lender} onChange={set("lender")} placeholder="BRAC Bank" required /></Field>
            <Field label="Interest (% a year)"><input className={inputClass} inputMode="decimal" value={form.ratePct} onChange={set("ratePct")} placeholder="14" required /></Field>
            <Field label="Amount borrowed (৳)"><input className={inputClass} inputMode="decimal" value={form.principal} onChange={set("principal")} required /></Field>
            <Field label="Still owed today (৳)"><input className={inputClass} inputMode="decimal" value={form.balance} onChange={set("balance")} required /></Field>
            <Field label="Monthly installment (৳)"><input className={inputClass} inputMode="decimal" value={form.installment} onChange={set("installment")} required /></Field>
            <Field label="Tenure (months)"><input className={inputClass} type="number" min={1} value={form.tenureMonths} onChange={set("tenureMonths")} required /></Field>
            <Field label="Installment already in the calendar?" hint="Pick it to link it, or leave empty to create a new monthly bill.">
              <Picker variant="field" label="Installment already in the calendar?" value={form.linkBillId} onChange={(v) => setForm({ ...form, linkBillId: v })} options={[{ value: "", label: "No — create the bill" }, ...bills.map((b) => ({ value: b.id, label: `${b.name} · ${b.amountText}` }))]} />
            </Field>
            {!form.linkBillId && (
              <>
                <Field label="Due day of the month"><input className={inputClass} type="number" min={1} max={31} value={form.dueDay} onChange={set("dueDay")} /></Field>
                <Field label="Paid from">
                  <Picker variant="field" label="Paid from" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={walletOptions(wallets)} />
                </Field>
              </>
            )}
            <div className="sm:col-span-2 space-y-3">
              <Notice>{error}</Notice>
              <Button variant="primary" className="w-full" icon="check" disabled={busy}>Add debt</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
