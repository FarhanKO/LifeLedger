"use client";
// Dhar-Dena (IOU) ledger (Member 1 · Farhan): money lent to and borrowed from friends, family and shops.
// Lending is checked against "safe to lend" and the borrower's Lending Trust Score; reminders open the user's own
// WhatsApp or SMS with a polite message in Bangla or English (nothing is sent by LifeLedger).
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip, Empty, Notice, Progress, cx, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as debtService from "@/server/modules/debt/service";
import type { WalletOption } from "./DebtCards";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Ledger = Awaited<ReturnType<typeof debtService.ledger>>;
type Loan = Ledger["loans"][number];
type Contact = Ledger["contacts"][number];
type SafeToLend = Awaited<ReturnType<typeof debtService.safeToLend>>;
type Reminder = Awaited<ReturnType<typeof debtService.reminder>>;

const RELATIONS = [["FRIEND", "Friend"], ["RELATIVE", "Relative"], ["COLLEAGUE", "Colleague"], ["SHOP", "Shop (baki)"], ["OTHER", "Other"]];
const LINK_BUTTON = "inline-flex h-9 items-center justify-center gap-2 rounded-[14px] px-3 text-sm font-semibold";
const TABS = [{ key: "LENT", label: "They owe me" }, { key: "BORROWED", label: "I owe" }, { key: "SETTLED", label: "Settled" }] as const;

export function IouLedger({ ledger, wallets, today }: { ledger: Ledger; wallets: WalletOption[]; today: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("LENT");
  const [repaying, setRepaying] = useState<Loan | null>(null);
  const [reminding, setReminding] = useState<Loan | null>(null);
  const [trust, setTrust] = useState<Contact | null>(null);
  const { run, error } = useAction();

  const shown = ledger.loans.filter((l) => (tab === "SETTLED" ? l.status.key === "SETTLED" : l.direction === tab && l.status.key !== "SETTLED"));
  return (
    <>
      {/* The two totals also switch the list below: "Others owe me" → They owe me, "I owe others" → I owe. */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Total label="Others owe me" value={ledger.totals.owedToMeText} sub={`${ledger.totals.overdue} overdue`} tone="text-green" active={tab === "LENT"} onClick={() => setTab("LENT")} />
        <Total label="I owe others" value={ledger.totals.iOweText} sub="Not counted in debt-to-income" tone="text-red" active={tab === "BORROWED"} onClick={() => setTab("BORROWED")} />
        <Total label="Net position" value={ledger.totals.netText} sub="Money lent is a receivable, not spending" />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full rounded-full border border-line bg-white p-1.5 sm:w-auto" role="tablist" aria-label="Which loans to show">
          {TABS.map((t) => {
            const count = ledger.loans.filter((l) => (t.key === "SETTLED" ? l.status.key === "SETTLED" : l.direction === t.key && l.status.key !== "SETTLED")).length;
            return (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className={cx("flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors sm:flex-none sm:px-5", tab === t.key ? "bg-ink text-white shadow-sm" : "text-nav hover:bg-card hover:text-primary")}>
                {t.label}
                <span className={cx("rounded-full px-1.5 text-[11px]", tab === t.key ? "bg-white/20" : "bg-card")}>{count}</span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <AddContactButton />
          <LoanButton contacts={ledger.contacts} wallets={wallets} today={today} />
        </div>
      </div>
      <Notice className="mt-3">{error}</Notice>

      <div className="mt-3 space-y-2">
        {shown.length === 0 && <Empty icon="hand-coins" text={tab === "LENT" ? "Nobody owes you money right now." : tab === "BORROWED" ? "You don't owe anyone." : "No settled loans yet."} />}
        {shown.map((l) => (
          <div key={l.id} className="rounded-inner bg-white p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-xs font-semibold">{l.contact.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold">{l.contact.name}</p>
                  <b className="num shrink-0">{l.outstandingText}</b>
                </div>
                <p className="text-xs text-secondary">{l.direction === "LENT" ? "Lent" : "Borrowed"} {l.amountText} on {l.startedLabel}{l.note && ` · ${l.note}`}</p>
                <Chip tone={l.status.tone as Tone} dot className="mt-2">{l.status.label}</Chip>
              </div>
            </div>
            {l.repaid > 0 && <Progress value={(l.repaid / l.amount) * 100} className="mt-3 !bg-card" barClass="bg-green" />}
            {l.status.key !== "SETTLED" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon="check" onClick={() => setRepaying(l)}>{l.direction === "LENT" ? "Record repayment" : "Repay"}</Button>
                {l.direction === "LENT" && <Button size="sm" variant="soft" icon="message" onClick={() => setReminding(l)}>Send a reminder</Button>}
                <button className="ml-auto grid size-9 place-items-center rounded-[12px] border border-line text-red hover:bg-red-bg" aria-label="Delete loan" onClick={() => confirm(`Delete this entry with ${l.contact.name}? Wallet movements stay in Transactions.`) && run(() => api(`/api/iou/loans/${l.id}`, { method: "DELETE" }))}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <p className="caption mt-6">People &amp; Lending Trust Score</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ledger.contacts.map((c) => (
          <button key={c.id} onClick={() => setTrust(c)} className="flex items-center gap-3 rounded-inner bg-white p-3.5 text-left hover:ring-2 hover:ring-active">
            <span className={cx("grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold", c.trust.tone === "green" ? "bg-green-bg text-green" : c.trust.tone === "amber" ? "bg-amber-bg text-amber" : "bg-red-bg text-red")}>{c.trust.score}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{c.name}</span>
              <span className="block text-xs text-secondary">{c.trust.level} · {c.loans} loan{c.loans === 1 ? "" : "s"}</span>
            </span>
          </button>
        ))}
      </div>

      {repaying && <RepayModal loan={repaying} wallets={wallets} onClose={() => setRepaying(null)} />}
      {reminding && <ReminderModal loan={reminding} onClose={() => setReminding(null)} />}
      {trust && <TrustModal contact={trust} onClose={() => setTrust(null)} />}
    </>
  );
}

/** A total at the top of the ledger. With `onClick` it is a button that shows that side of the list. */
function Total({ label, value, sub, tone, active, onClick }: { label: string; value: string; sub: string; tone?: string; active?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <p className="text-xs text-secondary">{label}</p>
      <p className={cx("num mt-1 text-xl font-bold", tone)}>{value}</p>
      <p className="mt-0.5 text-[11px] text-secondary">{sub}</p>
    </>
  );
  if (!onClick) return <div className="rounded-inner bg-white p-4">{body}</div>;
  return (
    <button onClick={onClick} aria-pressed={active} className={cx("rounded-inner bg-white p-4 text-left transition-shadow hover:ring-2 hover:ring-active", active && "ring-2 ring-ink")}>
      {body}
    </button>
  );
}

function AddContactButton() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", relation: "FRIEND" });
  const { run, busy, error } = useAction();
  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => api("/api/iou/contacts", { body: { ...form, phone: form.phone || undefined } }), () => setOpen(false));
  }
  return (
    <>
      <Button size="sm" icon="user-plus" onClick={() => setOpen(true)}>Add person</Button>
      {open && (
        <Modal title="Add a person or shop" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Name"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus /></Field>
            <Field label="Phone (for WhatsApp / SMS reminders)"><input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01711-000000" /></Field>
            <Field label="Relation">
              <Picker variant="field" label="Relation" value={form.relation} onChange={(v) => setForm({ ...form, relation: v })} options={RELATIONS.map(([k, v]) => ({ value: k, label: v }))} />
            </Field>
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Add</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Lend or borrow. For lending, the safe-to-lend limit for the chosen person is shown before saving. */
function LoanButton({ contacts, wallets, today }: { contacts: Contact[]; wallets: WalletOption[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ contactId: contacts[0]?.id ?? "", direction: "LENT", amount: "", dueOn: "", walletId: wallets[0]?.id ?? "", note: "" });
  const [check, setCheck] = useState<SafeToLend | null>(null);
  const [warning, setWarning] = useState("");
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  // Ask the server how much is safe to lend to this person whenever the person changes.
  useEffect(() => {
    if (!open || form.direction !== "LENT" || !form.contactId) return;
    api<SafeToLend>(`/api/iou/safe-to-lend?contactId=${form.contactId}`).then(setCheck).catch(() => setCheck(null));
  }, [open, form.direction, form.contactId]);
  const shownCheck = form.direction === "LENT" ? check : null; // borrowing needs no check

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => api<{ warning: string | null }>("/api/iou/loans", { body: { ...form, walletId: form.walletId || undefined, note: form.note || undefined } }),
      (r) => (r.warning ? setWarning(r.warning) : setOpen(false)),
    );
  }
  return (
    <>
      <Button size="sm" variant="primary" icon="plus" onClick={() => { setWarning(""); setOpen(true); }} disabled={!contacts.length} title={contacts.length ? undefined : "Add a person first"}>Lend or borrow</Button>
      {open && (
        <Modal title="Lend or borrow" onClose={() => setOpen(false)}>
          {warning ? (
            <>
              <Notice tone="amber">Saved. {warning}</Notice>
              <Button variant="primary" className="mt-4 w-full" onClick={() => setOpen(false)}>OK</Button>
            </>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <div className="flex rounded-full bg-card p-1">
                {[["LENT", "I lent"], ["BORROWED", "I borrowed"]].map(([k, v]) => (
                  <button type="button" key={k} onClick={() => setForm({ ...form, direction: k })} className={cx("flex-1 rounded-full py-2 text-sm font-semibold", form.direction === k ? "bg-ink text-white" : "text-nav")}>{v}</button>
                ))}
              </div>
              <Field label="Person">
                <Picker variant="field" label="Person" value={form.contactId} onChange={(v) => setForm({ ...form, contactId: v })} options={contacts.map((c) => ({ value: c.id, label: c.name }))} />
              </Field>
              {shownCheck && (
                <div className="rounded-[14px] bg-card p-3 text-xs leading-5">
                  <p className="flex items-center justify-between gap-2"><b className="text-sm">Safe to lend: {shownCheck.limitText}</b><Chip tone={shownCheck.trust.tone as Tone}>Trust {shownCheck.trust.score} · {shownCheck.trust.level}</Chip></p>
                  <p className="mt-1 text-nav">{shownCheck.explanation}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} required /></Field>
                <Field label="To be returned by"><input className={inputClass} type="date" min={today} value={form.dueOn} onChange={set("dueOn")} required /></Field>
              </div>
              <Field label="Wallet" hint="Leave empty for goods on credit (baki) — no money moves.">
                <Picker variant="field" label="Wallet" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={[{ value: "", label: "No wallet (baki)" }, ...walletOptions(wallets)]} />
              </Field>
              <Field label="Note"><input className={inputClass} value={form.note} onChange={set("note")} placeholder="For his sister's admission fee" /></Field>
              <Notice>{error}</Notice>
              <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save</Button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}

function RepayModal({ loan, wallets, onClose }: { loan: Loan; wallets: WalletOption[]; onClose: () => void }) {
  const [amount, setAmount] = useState(String(loan.outstanding));
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const { run, busy, error } = useAction();
  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => api(`/api/iou/loans/${loan.id}/repay`, { body: { amount, walletId: walletId || undefined } }), onClose);
  }
  return (
    <Modal title={loan.direction === "LENT" ? `${loan.contact.name} paid back` : `Repay ${loan.contact.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Amount (৳)" hint={`${loan.outstandingText} is still open. A partial amount keeps the loan open.`}>
          <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </Field>
        <Field label={loan.direction === "LENT" ? "Into wallet" : "From wallet"}>
          <Picker variant="field" label={loan.direction === "LENT" ? "Into wallet" : "From wallet"} value={walletId} onChange={setWalletId} options={[{ value: "", label: "No wallet (settled in goods)" }, ...walletOptions(wallets)]} />
        </Field>
        <Notice>{error}</Notice>
        <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save</Button>
      </form>
    </Modal>
  );
}

function ReminderModal({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [tone, setTone] = useState("FRIENDLY");
  const [data, setData] = useState<Reminder | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    api<Reminder>(`/api/iou/loans/${loan.id}/reminder?lang=${lang}&tone=${tone}`).then(setData).catch(() => setData(null));
  }, [loan.id, lang, tone]);
  return (
    <Modal title={`Remind ${loan.contact.name}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Language">
          <Picker variant="field" label="Language" value={lang} onChange={(v) => setLang(v as "en" | "bn")} options={[{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }]} />
        </Field>
        <Field label="Tone">
          <Picker variant="field" label="Tone" value={tone} onChange={setTone} options={[{ value: "FRIENDLY", label: "Friendly" }, { value: "MONTH_END", label: "Month-end" }, { value: "URGENT", label: "Firm" }]} />
        </Field>
      </div>
      <p className="mt-4 min-h-24 whitespace-pre-line rounded-[14px] bg-card p-4 text-[15px] leading-7">{data?.text ?? "…"}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <a href={data?.hasPhone ? data.whatsapp : undefined} target="_blank" rel="noreferrer" className={cx(LINK_BUTTON, "bg-ink text-white", !data?.hasPhone && "pointer-events-none opacity-40")}><Icon name="message" size={16} />WhatsApp</a>
        <a href={data?.hasPhone ? data.sms : undefined} className={cx(LINK_BUTTON, "border border-line bg-white", !data?.hasPhone && "pointer-events-none opacity-40")}><Icon name="phone" size={16} />SMS</a>
        <Button size="sm" variant="soft" icon={copied ? "check" : "copy"} onClick={() => data && navigator.clipboard.writeText(data.text).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</Button>
      </div>
      {data && !data.hasPhone && <p className="mt-2 text-xs text-secondary">Add {loan.contact.name}&apos;s phone number to send it on WhatsApp or SMS.</p>}
    </Modal>
  );
}

function TrustModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  return (
    <Modal title={`${contact.name} · Lending Trust Score`} onClose={onClose}>
      <p className="flex items-baseline gap-2"><span className="num text-[40px] font-bold leading-none">{contact.trust.score}</span><Chip tone={contact.trust.tone as Tone} dot>{contact.trust.level}</Chip></p>
      <p className="mt-2 text-sm text-nav">Owes you {contact.owesMeText} · you owe {contact.iOweText}</p>
      {contact.trust.factors.length === 0 && <p className="mt-4 text-sm text-secondary">No lending history yet — a new borrower starts at 50.</p>}
      <div className="mt-4 space-y-3">
        {contact.trust.factors.map((f) => (
          <div key={f.label}>
            <div className="flex justify-between text-[13px]"><span>{f.label} · {f.detail}</span><b>{f.points} / {f.weight}</b></div>
            <Progress value={(f.points / f.weight) * 100} className="mt-1.5 h-1.5 !bg-card" />
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-secondary">Built only from your own records with this person. It scales how much LifeLedger says is safe to lend them.</p>
    </Modal>
  );
}
