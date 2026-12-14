"use client";
// Festival Shield: plan a festival from a cost template, ring-fence bonuses in its vault, top up from
// regular money (blocked by the hangover guardrail when next month's essentials would be at risk).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type { Festival, FestivalTemplate, WalletOption } from "./types";

const SHARE_BG: Record<string, string> = { ink: "bg-ink", blue: "bg-blue", violet: "bg-violet", amber: "bg-amber", green: "bg-green" };
type Share = { label: string; percent: number; color: string };

export function FestivalShield({ festivals, templates, wallets }: { festivals: Festival[]; templates: FestivalTemplate[]; wallets: WalletOption[] }) {
  const [planning, setPlanning] = useState(false);
  const upcoming = festivals.filter((f) => !f.past);
  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon name="gift" size={20} />Festival Shield</h2>
          <p className="text-sm text-secondary">Festival money is ring-fenced in a vault, and next month&apos;s basics stay locked.</p>
        </div>
        <Button variant="soft" icon="plus" onClick={() => setPlanning(true)}>Plan a festival</Button>
      </div>
      {upcoming.length === 0 ? (
        <Card className="mt-4 text-center text-sm text-secondary">No festival planned yet — plan Eid, Puja, Pohela Boishakh or Christmas from a cost template.</Card>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {upcoming.map((f) => <FestivalCard key={f.id} festival={f} wallets={wallets} />)}
        </div>
      )}
      {planning && <PlanFestival templates={templates} onClose={() => setPlanning(false)} />}
    </section>
  );
}

function FestivalCard({ festival: f, wallets }: { festival: Festival; wallets: WalletOption[] }) {
  const [modal, setModal] = useState<"bonus" | "top-up" | "split" | null>(null);
  const { run, busy, error } = useAction();
  function remove() {
    if (!confirm(`Delete ${f.name}? Bonus and top-up entries stay in Transactions.`)) return;
    run(() => api(`/api/festivals/${f.id}`, { method: "DELETE" }));
  }
  return (
    <Card hero>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{f.name}</h3>
        <Chip tone="violet" dot>{f.dateLabel} · {f.daysLeft} days</Chip>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-xs text-secondary">Festival Vault · ring-fenced</span>
        <span className="num text-xl font-bold">{f.vaultText}</span>
      </div>
      <p className="mt-1 text-[11px] text-secondary">Set aside {f.sources.openingText} · bonuses {f.sources.bonusText} · top-ups {f.sources.topUpsText}</p>
      <div className="mt-3 flex h-2.5 gap-1">
        {f.allocations.map((a) => <span key={a.label} className={cx("rounded-full", SHARE_BG[a.color])} style={{ width: `${a.percent}%` }} />)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-nav">
        {f.allocations.map((a) => (
          <span key={a.label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5"><span className={cx("size-1.5 rounded-full", SHARE_BG[a.color])} />{a.label} · {a.percent}%</span>
            <b className="num">{a.amountText}</b>
          </span>
        ))}
      </div>
      <p className="mt-3 flex gap-2 rounded-inner bg-white p-3 text-xs text-nav"><Icon name="lock" size={16} className="shrink-0 text-green" />{f.guardrail.message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" icon="gift" onClick={() => setModal("bonus")}>Add bonus</Button>
        <Button size="sm" icon="plus" onClick={() => setModal("top-up")}>Top up</Button>
        <Button size="sm" variant="ghost" icon="pencil" onClick={() => setModal("split")}>Edit split</Button>
        <Button size="sm" variant="ghost" icon="trash" onClick={remove} disabled={busy} aria-label={`Delete ${f.name}`}>Delete</Button>
      </div>
      {error && <Notice className="mt-3">{error}</Notice>}
      {(modal === "bonus" || modal === "top-up") && <MoneyModal festival={f} kind={modal} wallets={wallets} onClose={() => setModal(null)} />}
      {modal === "split" && <SplitModal festival={f} onClose={() => setModal(null)} />}
    </Card>
  );
}

/** A bonus is income (recorded in the tracker, lands in the vault); a top-up moves regular money in. */
function MoneyModal({ festival: f, kind, wallets, onClose }: { festival: Festival; kind: "bonus" | "top-up"; wallets: WalletOption[]; onClose: () => void }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [walletId, setWalletId] = useState(wallets.find((w) => w.name.includes("Bank"))?.id ?? wallets[0]?.id ?? "");
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api(`/api/festivals/${f.id}/${kind}`, { body: { amount, walletId } });
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={kind === "bonus" ? `${f.name} bonus` : `Top up the ${f.name} vault`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-nav">
          {kind === "bonus"
            ? "Recorded as income in Transactions (category Festival bonus) and ring-fenced in this vault — it is not counted as spendable income in your budget."
            : `Moves regular money into the vault. Blocked if it would eat into next month's locked rent, utilities and groceries (${f.guardrail.amountText}).`}
        </p>
        <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
        <Field label={kind === "bonus" ? "Received in" : "From wallet"}>
          <select className={inputClass} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            {wallets.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.balanceText}</option>)}
          </select>
        </Field>
        {error && <p className="flex gap-2 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red"><Icon name="lock" size={16} className="mt-0.5 shrink-0" />{error}</p>}
        <Button variant="primary" icon="check" className="w-full">{kind === "bonus" ? "Add to the vault" : "Top up"}</Button>
      </form>
    </Modal>
  );
}

/** Edit the cost split (shares must add up to 100%). */
function SplitModal({ festival: f, onClose }: { festival: Festival; onClose: () => void }) {
  const router = useRouter();
  const [shares, setShares] = useState<Share[]>(f.shares);
  const [error, setError] = useState("");
  const total = shares.reduce((a, s) => a + (Number(s.percent) || 0), 0);
  const set = (i: number, patch: Partial<Share>) => setShares(shares.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/festivals/${f.id}`, { method: "PATCH", body: { shares } });
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={`${f.name} · cost split`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        {shares.map((s, i) => (
          <div key={i} className="grid grid-cols-[1fr_88px_36px] gap-2">
            <input className={inputClass} value={s.label} onChange={(e) => set(i, { label: e.target.value })} aria-label="Part" />
            <input className={inputClass} inputMode="numeric" value={s.percent} onChange={(e) => set(i, { percent: Number(e.target.value) || 0 })} aria-label="Percent" />
            <button type="button" onClick={() => setShares(shares.filter((_, n) => n !== i))} className="grid place-items-center rounded-full hover:bg-card" aria-label="Remove"><Icon name="x" size={16} /></button>
          </div>
        ))}
        <div className="flex items-center justify-between text-sm">
          {shares.length < 5 && <button type="button" className="font-semibold text-blue" onClick={() => setShares([...shares, { label: "Other", percent: 0, color: ["ink", "blue", "violet", "amber", "green"][shares.length] }])}>+ Add a part</button>}
          <span className={total === 100 ? "text-green" : "text-red"}>Total {total}%</span>
        </div>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" icon="check" className="w-full" disabled={total !== 100}>Save split</Button>
      </form>
    </Modal>
  );
}

function PlanFestival({ templates, onClose }: { templates: FestivalTemplate[]; onClose: () => void }) {
  const router = useRouter();
  const [template, setTemplate] = useState(templates[0]?.name ?? "");
  const [name, setName] = useState(templates[0]?.name ?? "");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const chosen = templates.find((t) => t.name === template);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/festivals", { body: { name, date, template } });
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title="Plan a festival" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Cost template">
          <select className={inputClass} value={template} onChange={(e) => { setTemplate(e.target.value); setName(e.target.value); }}>
            {templates.map((t) => <option key={t.id}>{t.name}</option>)}
          </select>
        </Field>
        {chosen && <p className="text-xs text-secondary">{chosen.components.map((c) => `${c.label} ${c.percent}%`).join(" · ")}</p>}
        <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Date"><input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" icon="check" className="w-full">Create the vault</Button>
      </form>
    </Modal>
  );
}
