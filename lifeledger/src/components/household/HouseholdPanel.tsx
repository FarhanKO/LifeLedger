"use client";
// Household Collaboration (Member 4 · Shifat): members and roles, shared expenses split three ways, settle-up,
// a shared budget, shared goals and per-member privacy. Every share lands in each member's own tracker.
import { useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Empty, Notice, Progress, cx, type Tone } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as householdService from "@/server/modules/household/service";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Overview = Awaited<ReturnType<typeof householdService.overview>>;
export type Household = NonNullable<Overview["household"]>;
type Invitation = Overview["invitations"][number];
type Wallet = { id: string; name: string; balanceText: string };

const ROLE_TONE: Record<string, Tone> = { OWNER: "ink", CONTRIBUTOR: "blue", VIEWER: "neutral" };
const SHAREABLE = [["income", "Income"], ["budget", "Spending"], ["goals", "Goals"], ["emergencyFund", "Emergency fund"], ["debts", "Debts"]];
const SPLITS = [["EQUAL", "Equally"], ["INCOME", "By income"], ["PERCENT", "Custom %"]];

/** No household yet: start one, or answer an invitation. */
export function StartHousehold({ invitations }: { invitations: Invitation[] }) {
  const [name, setName] = useState("");
  const { run, busy, error } = useAction();
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <Card>
        <h2 className="text-lg font-semibold">Start a household</h2>
        <p className="mt-1 text-sm text-secondary">Share bills with family or flatmates, split them fairly and see who owes whom. You choose what each person can see.</p>
        <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/household", { body: { name } })); }} className="mt-4 space-y-3">
          <Field label="Household name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ahmed family" required /></Field>
          <Notice>{error}</Notice>
          <Button variant="primary" icon="house" disabled={busy}>Create household</Button>
        </form>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Invitations</h2>
        {invitations.length === 0 && <p className="mt-2 text-sm text-secondary">No invitations. Ask a family member to invite your email.</p>}
        <div className="mt-3 space-y-2">
          {invitations.map((i) => (
            <div key={i.id} className="rounded-inner bg-white p-4">
              <p className="font-semibold">{i.household}</p>
              <p className="text-xs text-secondary">{i.invitedBy} invited you as {i.role} · {i.invitedOn}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="primary" icon="check" disabled={busy} onClick={() => run(() => api(`/api/household/invitations/${i.id}`, { body: { accept: true } }))}>Join</Button>
                <Button size="sm" disabled={busy} onClick={() => run(() => api(`/api/household/invitations/${i.id}`, { body: { accept: false } }))}>Decline</Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function InviteButton() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", name: "", role: "CONTRIBUTOR" });
  const { run, busy, error } = useAction();
  return (
    <>
      <Button icon="user-plus" onClick={() => setOpen(true)}>Invite</Button>
      {open && (
        <Modal title="Invite a family member" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/household/invite", { body: form }), () => setOpen(false)); }} className="space-y-3">
            <Field label="Name"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus /></Field>
            <Field label="Email" hint="They see the invitation on their Household page after signing in."><input className={inputClass} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <Field label="Role">
              <Picker variant="field" label="Role" value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={[{ value: "CONTRIBUTOR", label: "Contributor — adds and splits expenses" }, { value: "VIEWER", label: "Viewer — can only look" }]} />
            </Field>
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="send" disabled={busy}>Send invitation</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Add a shared expense I paid, split equally, by income or by custom percentages. */
export function ExpenseButton({ h, wallets, categories }: { h: Household; wallets: Wallet[]; categories: string[] }) {
  const active = h.members.filter((m) => m.status === "ACTIVE");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", categoryName: categories.includes("Groceries") ? "Groceries" : categories[0], amount: "", walletId: wallets[0]?.id ?? "", splitRule: "EQUAL", spentOn: "" });
  const [percents, setPercents] = useState<Record<string, string>>(Object.fromEntries(active.map((m) => [m.id, String(Math.round(100 / active.length))])));
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  const total = Object.values(percents).reduce((a, b) => a + (Number(b) || 0), 0);

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...form, spentOn: form.spentOn || undefined, percents: form.splitRule === "PERCENT" ? Object.fromEntries(Object.entries(percents).map(([k, v]) => [k, Number(v) || 0])) : undefined };
    run(() => api("/api/household/expenses", { body }), () => setOpen(false));
  }
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Add shared expense</Button>
      {open && (
        <Modal title="Add a shared expense" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="What for"><input className={inputClass} value={form.title} onChange={set("title")} placeholder="Monthly bazaar" required autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} required /></Field>
              <Field label="Category"><Picker variant="field" label="Category" value={form.categoryName} onChange={(v) => setForm({ ...form, categoryName: v })} options={categories.map((c) => ({ value: c, label: c }))} /></Field>
              <Field label="I paid from"><Picker variant="field" label="I paid from" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={walletOptions(wallets)} /></Field>
              <Field label="Date"><input className={inputClass} type="date" value={form.spentOn} onChange={set("spentOn")} /></Field>
            </div>
            <div className="flex rounded-full bg-card p-1">
              {SPLITS.map(([k, v]) => (
                <button type="button" key={k} onClick={() => setForm({ ...form, splitRule: k })} className={cx("flex-1 rounded-full py-2 text-xs font-semibold", form.splitRule === k ? "bg-ink text-white" : "text-nav")}>{v}</button>
              ))}
            </div>
            {form.splitRule === "INCOME" && <p className="text-xs text-secondary">Each member pays in proportion to their safe monthly income from their assessment.</p>}
            {form.splitRule === "PERCENT" && (
              <div className="space-y-2">
                {active.map((m) => (
                  <label key={m.id} className="flex items-center gap-3 text-sm">
                    <span className="flex-1">{m.name}</span>
                    <input className={cx(inputClass, "!h-9 !w-20 shrink-0")} inputMode="decimal" value={percents[m.id]} onChange={(e) => setPercents({ ...percents, [m.id]: e.target.value })} />%
                  </label>
                ))}
                <p className={cx("text-xs", total === 100 ? "text-green" : "text-red")}>Total {total}% (must be 100%)</p>
              </div>
            )}
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Add and split</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Members, their balances, roles and what they chose to share; settle-up suggestions. */
export function MembersCard({ h, wallets }: { h: Household; wallets: Wallet[] }) {
  const [paying, setPaying] = useState<Household["settleUp"][number] | null>(null);
  const { run, error } = useAction();
  return (
    <Card>
      <h2 className="text-lg font-semibold">Members &amp; balances</h2>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-3 space-y-2">
        {h.members.map((m) => (
          <div key={m.id} className="rounded-inner bg-white p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-bg text-xs font-semibold text-blue">{m.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold">{m.name}{m.isMe && " (you)"}</p>
                  {m.status === "ACTIVE" && <b className={cx("num shrink-0", m.balance > 0 ? "text-green" : m.balance < 0 ? "text-red" : "text-secondary")}>{m.balanceText}</b>}
                </div>
                <p className="truncate text-xs text-secondary">{m.status === "INVITED" ? `Invited · ${m.email}` : m.balanceLabel}</p>
                <Chip tone={ROLE_TONE[m.role]} className="mt-2">{m.roleLabel}</Chip>
              </div>
            </div>
            {m.shared.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-nav">
                {m.shared.map((s) => <span key={s.key}>{s.label}: <b>{s.value}</b></span>)}
              </div>
            )}
            {h.me.isOwner && !m.isMe && (
              <div className="mt-3 flex flex-wrap gap-2">
                {m.status === "ACTIVE" && (
                  <Picker variant="field" label={`Role of ${m.name}`} value={m.role} onChange={(v) => run(() => api(`/api/household/members/${m.id}`, { method: "PATCH", body: { role: v } }))} buttonClassName="!h-8 !w-auto text-xs" options={[{ value: "CONTRIBUTOR", label: "Contributor" }, { value: "VIEWER", label: "Viewer" }, { value: "OWNER", label: "Owner" }]} />
                )}
                <Button size="sm" variant="ghost" icon="x" className="!h-8 text-red" onClick={() => confirm(`Remove ${m.name} from the household?`) && run(() => api(`/api/household/members/${m.id}`, { method: "DELETE" }))}>Remove</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="caption mt-5">Settle up</p>
      {h.settleUp.length === 0 ? (
        <p className="mt-2 text-sm text-secondary">Everyone is even.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {h.settleUp.map((s) => (
            <li key={`${s.from}-${s.to}`} className="flex flex-wrap items-center gap-2 rounded-[14px] bg-white px-3.5 py-2.5 text-sm">
              <span className="flex-1"><b>{s.fromName}</b> pays <b>{s.toName}</b></span>
              <b className="num">{s.amountText}</b>
              {s.mine && <Button size="sm" variant="primary" icon="send" onClick={() => setPaying(s)}>Pay back</Button>}
            </li>
          ))}
        </ul>
      )}
      {h.settlements.length > 0 && <p className="mt-3 text-xs text-secondary">Recent: {h.settlements.slice(0, 3).map((s) => `${s.text} (${s.dateLabel})`).join(" · ")}</p>}
      {paying && <SettleModal s={paying} wallets={wallets} onClose={() => setPaying(null)} />}
    </Card>
  );
}

function SettleModal({ s, wallets, onClose }: { s: Household["settleUp"][number]; wallets: Wallet[]; onClose: () => void }) {
  const [amount, setAmount] = useState(String(s.amount));
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const { run, busy, error } = useAction();
  return (
    <Modal title={`Pay ${s.toName} back`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/household/settle", { body: { toMemberId: s.to, amount, walletId } }), onClose); }} className="space-y-3">
        <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        <Field label="From wallet"><Picker variant="field" label="From wallet" value={walletId} onChange={setWalletId} options={walletOptions(wallets)} /></Field>
        <p className="text-xs text-secondary">The money leaves your wallet and arrives in {s.toName}&apos;s; both of you see it in Transactions.</p>
        <Notice>{error}</Notice>
        <Button variant="primary" className="w-full" icon="check" disabled={busy}>Pay {s.toName}</Button>
      </form>
    </Modal>
  );
}

export function ExpensesCard({ h }: { h: Household }) {
  const { run, error } = useAction();
  return (
    <Card>
      <h2 className="text-lg font-semibold">Shared expenses</h2>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-3 space-y-2">
        {h.expenses.length === 0 && <Empty icon="receipt" text="No shared expenses yet. Add the bazaar, rent or a utility bill and split it." />}
        {h.expenses.map((e) => (
          <details key={e.id} className="rounded-inner bg-white p-3.5">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1"><b>{e.title}</b><span className="block text-xs text-secondary">{e.paidBy} paid · {e.categoryName} · {e.dateLabel}</span></span>
              <Chip>{e.splitLabel}</Chip>
              <b className="num">{e.amountText}</b>
            </summary>
            <ul className="mt-2 space-y-1 text-xs">
              {e.shares.map((s) => <li key={s.name} className="flex justify-between"><span>{s.name} · {s.percent}%</span><span className="num">{s.amountText}</span></li>)}
            </ul>
            {e.canDelete && <Button size="sm" variant="ghost" icon="trash" className="mt-2 !h-8 text-red" onClick={() => confirm(`Delete ${e.title}? Everyone's share is reversed.`) && run(() => api(`/api/household/expenses/${e.id}`, { method: "DELETE" }))}>Delete</Button>}
          </details>
        ))}
      </div>
    </Card>
  );
}

export function BudgetCard({ h, categories }: { h: Household; categories: string[] }) {
  const [form, setForm] = useState({ categoryName: categories[0], monthlyLimit: "" });
  const { run, busy, error } = useAction();
  return (
    <Card>
      <h2 className="text-lg font-semibold">Shared budget · {h.month}</h2>
      <div className="mt-3 space-y-3">
        {h.budget.length === 0 && <p className="text-sm text-secondary">No shared limits yet.</p>}
        {h.budget.map((l) => (
          <div key={l.id}>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span>{l.categoryName}</span>
              <span className="flex items-center gap-1"><b className={cx("num", l.over && "text-red")}>{l.spentText}</b><span className="text-secondary">/ {l.limitText}</span>
                {h.me.canEdit && <button className="grid size-6 place-items-center rounded-full text-muted hover:text-red" aria-label={`Remove ${l.categoryName} limit`} onClick={() => run(() => api(`/api/household/budget/${l.id}`, { method: "DELETE" }))}><Icon name="x" size={12} /></button>}
              </span>
            </div>
            <Progress value={l.percent} className="mt-1.5 h-2" barClass={l.over ? "bg-red" : l.percent > 80 ? "bg-amber" : "bg-green"} />
          </div>
        ))}
      </div>
      {h.me.canEdit && (
        <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/household/budget", { method: "PUT", body: form }), () => setForm({ ...form, monthlyLimit: "" })); }} className="mt-4 flex flex-wrap gap-2">
          <Picker variant="field" label="Category" value={form.categoryName} onChange={(v) => setForm({ ...form, categoryName: v })} buttonClassName="!h-9 !w-auto flex-1" options={categories.map((c) => ({ value: c, label: c }))} />
          <input className={cx(inputClass, "!h-9 !w-28 shrink-0")} inputMode="decimal" placeholder="৳ limit" value={form.monthlyLimit} onChange={(e) => setForm({ ...form, monthlyLimit: e.target.value })} required aria-label="Monthly limit" />
          <Button size="sm" variant="soft" icon="check" disabled={busy}>Set</Button>
        </form>
      )}
      <Notice className="mt-2">{error}</Notice>
    </Card>
  );
}

export function SharedGoalsCard({ h, wallets }: { h: Household; wallets: Wallet[] }) {
  const [adding, setAdding] = useState(false);
  const [giving, setGiving] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", target: "", targetDate: "" });
  const [gift, setGift] = useState({ amount: "", walletId: wallets[0]?.id ?? "" });
  const { run, busy, error } = useAction();
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Shared goals</h2>
        {h.me.canEdit && <Button size="sm" variant="soft" icon="plus" onClick={() => setAdding(true)}>New</Button>}
      </div>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-3 space-y-3">
        {h.goals.length === 0 && <p className="text-sm text-secondary">Save together — Eid shopping, a family trip, Hajj for the parents.</p>}
        {h.goals.map((g) => (
          // Name, progress and buttons stay in view; the date and who added what open on hover or click.
          <ExpandCard key={g.id} as="div" bare hover className="rounded-inner bg-white p-4">
            <div className="flex items-center justify-between gap-2 text-sm"><b>{g.name}</b><span className="text-xs text-secondary">{g.percent}%</span></div>
            <p className="mt-1 text-sm"><b className="num">{g.savedText}</b><span className="text-secondary"> of {g.targetText}</span></p>
            <Progress value={g.percent} className="mt-2 !bg-card" barClass="bg-violet" />
            <WhenOpen>
              <p className="mt-2 text-xs text-nav">Target date: {g.dateLabel}</p>
              <p className="mt-1 text-xs text-secondary">{g.byMember.map((m) => `${m.name} ${m.amountText}`).join(" · ")}</p>
            </WhenOpen>
            <div className="mt-3 flex gap-2">
              {h.me.canEdit && <Button size="sm" variant="primary" icon="plus" onClick={() => setGiving(g.id)}>Add money</Button>}
              {h.me.isOwner && <Button size="sm" variant="ghost" icon="trash" className="text-red" onClick={() => confirm(`Delete ${g.name}?`) && run(() => api(`/api/household/goals/${g.id}`, { method: "DELETE" }))}>Delete</Button>}
            </div>
          </ExpandCard>
        ))}
      </div>
      {adding && (
        <Modal title="New shared goal" onClose={() => setAdding(false)}>
          <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/household/goals", { body: form }), () => setAdding(false)); }} className="space-y-3">
            <Field label="Goal"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target (৳)"><input className={inputClass} inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} required /></Field>
              <Field label="By"><input className={inputClass} type="date" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} required /></Field>
            </div>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Create</Button>
          </form>
        </Modal>
      )}
      {giving && (
        <Modal title="Add to the shared goal" onClose={() => setGiving(null)}>
          <form onSubmit={(e) => { e.preventDefault(); run(() => api(`/api/household/goals/${giving}/contribute`, { body: gift }), () => setGiving(null)); }} className="space-y-3">
            <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={gift.amount} onChange={(e) => setGift({ ...gift, amount: e.target.value })} required autoFocus /></Field>
            <Field label="From wallet"><Picker variant="field" label="From wallet" value={gift.walletId} onChange={(v) => setGift({ ...gift, walletId: v })} options={walletOptions(wallets)} /></Field>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Add</Button>
          </form>
        </Modal>
      )}
    </Card>
  );
}

/** What I let the household see (nothing by default). */
export function PrivacyCard({ h }: { h: Household }) {
  const { run, busy, error } = useAction();
  const toggle = (key: string) => {
    const next = h.me.visible.includes(key) ? h.me.visible.filter((v) => v !== key) : [...h.me.visible, key];
    run(() => api("/api/household/visibility", { method: "PUT", body: { visible: next } }));
  };
  // The switches stay in view; the activity list opens on hover or click.
  return (
    <ExpandCard hover>
      <h2 className="text-lg font-semibold">What I share</h2>
      <p className="mt-1 text-xs text-secondary">Your own numbers stay private unless you turn them on. Shared expenses are always visible to members.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SHAREABLE.map(([key, label]) => (
          <button key={key} disabled={busy} onClick={() => toggle(key)} className={cx("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold", h.me.visible.includes(key) ? "bg-ink text-white" : "bg-white text-nav")}>
            <Icon name={h.me.visible.includes(key) ? "eye" : "lock"} size={13} />{label}
          </button>
        ))}
      </div>
      <Notice className="mt-2">{error}</Notice>
      {h.activity.length > 0 && <ExpandLink label={`Activity (${h.activity.length})`} hideLabel="Hide the activity" className="mt-4" />}
      <WhenOpen>
        <ul className="mt-2 space-y-1.5 text-xs">
          {h.activity.map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{a.text}</span><span className="shrink-0 text-secondary">{a.when}</span></li>)}
        </ul>
      </WhenOpen>
      {!h.me.isOwner && (
        <Button size="sm" variant="ghost" icon="log-out" className="mt-4 text-red" onClick={() => confirm("Leave this household? Settle any open balance first.") && run(() => api(`/api/household/members/${h.members.find((m) => m.isMe)?.id}`, { method: "DELETE" }))}>Leave household</Button>
      )}
    </ExpandCard>
  );
}
