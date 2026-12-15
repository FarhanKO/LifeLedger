"use client";
// Festival Shield: plan a festival from a size template (Small / Moderate / Big — recommended from its name),
// ring-fence bonuses in its vault, top up from regular money (blocked by the hangover guardrail when next
// month's essentials would be at risk). Each card shows the vault and its split; hover or click for the rest.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type { Festival, FestivalTemplate, WalletOption } from "./types";
import { Picker, walletOptions } from "@/components/ui/Picker";
import { recommendSize } from "@/server/modules/budget/rules";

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
        <Card className="mt-4 text-center text-sm text-secondary">No festival planned yet — name any festival or celebration and pick a size: Small, Moderate or Big.</Card>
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
    <ExpandCard hero hover>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{f.name}</h3>
        <Chip tone="violet" dot>{f.dateLabel} · {f.daysLeft} days</Chip>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-xs text-secondary">Festival Vault · ring-fenced</span>
        <span className="num text-xl font-bold">{f.vaultText}</span>
      </div>
      <div className="mt-2 flex h-2.5 gap-1">
        {f.allocations.map((a) => <span key={a.label} className={cx("rounded-full", SHARE_BG[a.color])} style={{ width: `${a.percent}%` }} />)}
      </div>
      <WhenOpen>
        <p className="mt-2 text-[11px] text-secondary">Set aside {f.sources.openingText} · bonuses {f.sources.bonusText} · top-ups {f.sources.topUpsText}</p>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-nav">
          {f.allocations.map((a) => (
            <span key={a.label} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5"><span className={cx("size-1.5 rounded-full", SHARE_BG[a.color])} />{a.label} · {a.percent}%</span>
              <b className="num">{a.amountText}</b>
            </span>
          ))}
        </div>
        <p className="mt-3 flex gap-2 rounded-inner bg-white p-3 text-xs text-nav"><Icon name="lock" size={16} className="shrink-0 text-green" />{f.guardrail.message}</p>
      </WhenOpen>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" icon="gift" onClick={() => setModal("bonus")}>Add bonus</Button>
        <Button size="sm" icon="plus" onClick={() => setModal("top-up")}>Top up</Button>
        <WhenOpen inline>
          <Button size="sm" variant="ghost" icon="pencil" onClick={() => setModal("split")}>Edit split</Button>
          <Button size="sm" variant="ghost" icon="trash" onClick={remove} disabled={busy} aria-label={`Delete ${f.name}`}>Delete</Button>
        </WhenOpen>
        <ExpandLink label="Split & guardrail" className="ml-auto" />
      </div>
      {error && <Notice className="mt-3">{error}</Notice>}
      {(modal === "bonus" || modal === "top-up") && <MoneyModal festival={f} kind={modal} wallets={wallets} onClose={() => setModal(null)} />}
      {modal === "split" && <SplitModal festival={f} onClose={() => setModal(null)} />}
    </ExpandCard>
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
          <Picker variant="field" label={kind === "bonus" ? "Received in" : "From wallet"} value={walletId} onChange={setWalletId} options={walletOptions(wallets)} />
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

/**
 * Name the festival first: words in the name recommend a size ("Eid" → Big, "birthday" → Small) until the user
 * picks one themself. Sizes are reference data, so any festival in any country fits one of them.
 */
function PlanFestival({ templates, onClose }: { templates: FestivalTemplate[]; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string | null>(null); // null = follow the recommendation
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const recommended = recommendSize(name, templates);
  const template = picked ?? recommended?.name ?? "";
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
        <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Eid-ul-Fitr, Durga Puja, a wedding, a birthday…" required autoFocus /></Field>
        <Field label="Date"><input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-nav">How big is it?</legend>
          <div className="space-y-2" role="radiogroup" aria-label="Festival size">
            {templates.map((t) => {
              const on = t.name === template;
              return (
                <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => setPicked(t.name)}
                  className={cx("w-full rounded-inner border p-3 text-left transition-colors", on ? "border-ink bg-active" : "border-line bg-white hover:bg-card")}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {t.name}
                      {name.trim() && t.id === recommended?.id && <Chip tone="green">Recommended</Chip>}
                    </span>
                    {t.typicalText && <span className="num text-xs font-semibold text-nav">{t.typicalText}</span>}
                  </span>
                  <span className="mt-0.5 block text-xs text-secondary">{t.description}</span>
                  {on && <span className="mt-1 block text-[11px] text-secondary">{t.components.map((c) => `${c.label} ${c.percent}%`).join(" · ")}</span>}
                </button>
              );
            })}
          </div>
          {templates.some((t) => t.typicalText) && <p className="mt-2 text-[11px] text-muted">Typical cost = a share of one month&apos;s safe income in your budget. You can change the split later.</p>}
        </fieldset>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" icon="check" className="w-full" disabled={!template}>Create the vault</Button>
      </form>
    </Modal>
  );
}
