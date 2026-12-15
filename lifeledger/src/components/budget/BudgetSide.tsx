"use client";
// Right-hand cards of the budget: Overspend rebalancer (+ catch-up), surplus rule and the trade-off slider.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, ExpandLink, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice, Progress } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { formatTaka } from "@/server/core/money";
import type { Budget, Preview, TradeOff, WalletOption } from "./types";
import { Picker, walletOptions } from "@/components/ui/Picker";

export function BudgetSide({ budget: b, preview, wallets }: { budget: Budget; preview: Preview | null; wallets: WalletOption[] }) {
  return (
    <div className="space-y-4">
      <Rebalancer budget={b} preview={preview} />
      {b.catchUps.some((c) => c.status === "ACTIVE") && <CatchUps catchUps={b.catchUps.filter((c) => c.status === "ACTIVE")} wallets={wallets} />}
      {b.surplus && <Surplus month={b.month} surplus={b.surplus} />}
      <TradeOffCard budget={b} />
    </div>
  );
}

// ── Overspend rebalancer ──

function Rebalancer({ budget: b, preview }: { budget: Budget; preview: Preview | null }) {
  const [open, setOpen] = useState(false);
  const { run, error } = useAction();
  function setMaxCut(maxCutPct: number) {
    run(() => api(`/api/budgets/${b.month}`, { method: "PATCH", body: { maxCutPct } }));
  }
  // Headline: over or on plan, the new daily allowance and the buttons; the explanation opens on hover or click.
  return (
    <ExpandCard hover>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Overspend rebalancer</h2>
        {preview ? <Chip tone="red" dot>{preview.overText} over</Chip> : <Chip tone="green" dot>On plan</Chip>}
      </div>
      {preview ? (
        <>
          <WhenOpen><p className="mt-2 text-[13px] text-nav">{preview.note}</p></WhenOpen>
          <div className="mt-3 flex items-center justify-between rounded-inner bg-white p-4">
            <div><p className="text-xs text-secondary">New daily allowance</p><p className="text-2xl font-bold">{preview.dailyAfterText} / day</p></div>
            <p className="text-right text-xs"><span className="text-red">was {preview.dailyBeforeText}</span><span className="block text-secondary">{b.daysLeft} days left</span></p>
          </div>
          <ExpandLink label="Why and what happens next" hideLabel="Show less" className="mt-3" />
          <WhenOpen><p className="mt-2 text-xs text-nav">{preview.catchUp}</p></WhenOpen>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" icon="check" onClick={() => setOpen(true)}>Review &amp; accept</Button>
            <label className="flex h-9 items-center gap-1.5 rounded-[14px] border border-line bg-white px-3 text-sm font-semibold">
              <Icon name="sliders" size={15} />Max cut
              <Picker variant="plain" label="Largest cut per line" value={b.maxCutPct} onChange={(v) => setMaxCut(Number(v))}
                options={[10, 15, 20].map((p) => ({ value: String(p), label: `${p}%` }))} />
            </label>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-[13px] text-nav">Nothing is overspent this month.{b.rebalancedAt ? " Your last rebalance is already in the plan." : ""}</p>
          <ExpandLink label="How it works" hideLabel="Show less" className="mt-2" />
          <WhenOpen>
            <p className="mt-2 text-[13px] text-nav">If a line goes over, the rebalancer trims discretionary lines first, then goals — at most {b.maxCutPct}% of a line — and never essentials or locked lines.</p>
          </WhenOpen>
        </>
      )}
      {error && <Notice className="mt-3">{error}</Notice>}
      {open && preview && <RebalanceModal month={b.month} preview={preview} onClose={() => setOpen(false)} />}
    </ExpandCard>
  );
}

function RebalanceModal({ month, preview: p, onClose }: { month: string; preview: Preview; onClose: () => void }) {
  const router = useRouter();
  const [months, setMonths] = useState(3);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true);
    try {
      await api(`/api/budgets/${month}/rebalance`, { body: { apply: true, catchUpMonths: months } });
      router.refresh();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal title="Rebalanced plan" onClose={onClose}>
      <p className="text-sm text-nav">You are <b className="text-red">{p.overText}</b> over this month.</p>
      <ul className="mt-4 space-y-2 text-sm">
        {p.cuts.map((c) => <li key={c.line} className="flex justify-between rounded-[12px] bg-card px-3 py-2"><span>Trim {c.line}</span><b>−{c.cutText}</b></li>)}
        {p.raises.map((r) => <li key={r.line} className="flex justify-between rounded-[12px] bg-card px-3 py-2"><span>{r.line} matches what you spent</span><b>{r.toText}</b></li>)}
        {p.unplanned.map((u) => <li key={u.category} className="flex justify-between rounded-[12px] bg-card px-3 py-2"><span>New line for {u.category}</span><b>{u.amountText}</b></li>)}
      </ul>
      <p className="mt-3 text-xs text-secondary">Protected: {p.protected.join(", ")}.</p>
      {p.uncovered > 0 ? (
        <div className="mt-4">
          <p className="text-sm">Cuts cover <b>{p.coveredText}</b>. Recover the other <b>{p.uncoveredText}</b> over:</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {p.catchUpOptions.map((o) => (
              <button key={o.months} onClick={() => setMonths(o.months)} className={`rounded-[14px] border p-3 text-left text-sm ${months === o.months ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
                <b className="block">{o.months} month{o.months > 1 ? "s" : ""}</b>+{o.perMonthText}/mo
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-green">The cuts cover the whole overspend — no catch-up needed.</p>
      )}
      <p className="mt-4 rounded-[12px] bg-card px-3 py-2 text-sm">Daily allowance <b>{p.dailyBeforeText}</b> → <b>{p.dailyAfterText}</b></p>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      <Button variant="primary" icon="check" className="mt-5 w-full" disabled={busy} onClick={accept}>{busy ? "Applying…" : "Accept rebalanced plan"}</Button>
    </Modal>
  );
}

// ── Catch-up plans ──

function CatchUps({ catchUps, wallets }: { catchUps: Budget["catchUps"]; wallets: WalletOption[] }) {
  const [saving, setSaving] = useState<Budget["catchUps"][number] | null>(null);
  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="refresh" size={18} />Catch-up</h2>
      {catchUps.map((c) => (
        <div key={c.id} className="mt-3 rounded-inner bg-white p-4">
          <div className="flex items-center justify-between text-sm"><b>{c.label}</b><span className="text-secondary">{c.recoveredText} of {c.totalText}</span></div>
          <Progress value={c.percent} className="mt-2 !bg-card" barClass="bg-green" />
          <div className="mt-3 flex items-center justify-between text-xs text-secondary">
            <span>+{c.perMonthText} a month for {c.months} month{c.months > 1 ? "s" : ""}</span>
            <Button size="sm" variant="soft" icon="piggy-bank" onClick={() => setSaving(c)}>Save {c.nextText}</Button>
          </div>
        </div>
      ))}
      {saving && <SaveCatchUp catchUp={saving} wallets={wallets} onClose={() => setSaving(null)} />}
    </Card>
  );
}

function SaveCatchUp({ catchUp, wallets, onClose }: { catchUp: Budget["catchUps"][number]; wallets: WalletOption[]; onClose: () => void }) {
  const router = useRouter();
  const [walletId, setWalletId] = useState(wallets.find((w) => w.name.includes("Bank"))?.id ?? wallets[0]?.id ?? "");
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/catch-ups/${catchUp.id}/save`, { body: { walletId } });
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={`Save ${catchUp.nextText}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-nav">This month&apos;s catch-up moves into your emergency fund and is recorded in Transactions.</p>
        <Field label="From wallet">
          <Picker variant="field" label="From wallet" value={walletId} onChange={setWalletId} options={walletOptions(wallets)} />
        </Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" icon="check" className="w-full">Save to the fund</Button>
      </form>
    </Modal>
  );
}

// ── Surplus rule ──

function Surplus({ month, surplus }: { month: string; surplus: NonNullable<Budget["surplus"]> }) {
  const { run, busy, error } = useAction();
  function apply() {
    run(() => api(`/api/budgets/${month}/surplus`, { method: "POST" }));
  }
  return (
    <Card hero>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="trending-up" size={18} />You earned {surplus.extraText} more</h2>
      <p className="mt-1 text-xs text-nav">Surplus rule: emergency fund first, then half of the rest to goals, the rest is yours.</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <span className="rounded-[12px] bg-white p-2"><b className="block text-sm">{surplus.efText}</b>Emergency fund</span>
        <span className="rounded-[12px] bg-white p-2"><b className="block text-sm">{surplus.goalsText}</b>Goals</span>
        <span className="rounded-[12px] bg-white p-2"><b className="block text-sm">{surplus.personalText}</b>Personal</span>
      </div>
      <Button variant="primary" size="sm" icon="check" className="mt-3 w-full" onClick={apply} disabled={busy}>Add to my plan</Button>
      {error && <Notice className="mt-3">{error}</Notice>}
    </Card>
  );
}

// ── Trade-off slider ──

function TradeOffCard({ budget: b }: { budget: Budget }) {
  const router = useRouter();
  // Lines that can sensibly be trimmed: unlocked goals and discretionary lines with something planned.
  const options = b.groups.flatMap((g) => g.lines).filter((l) => (l.groupNo === 5 || l.groupNo === 6) && !l.locked && l.planned > 0);
  const [lineId, setLineId] = useState(options[0]?.id ?? "");
  const line = options.find((l) => l.id === lineId);
  const [cut, setCut] = useState(line ? Math.min(1500, Math.floor(line.planned / 100) * 100) : 0);
  const [result, setResult] = useState<TradeOff | null>(null);
  const [error, setError] = useState("");

  // Ask the server whenever the line or the cut changes (short delay so dragging doesn't flood it).
  useEffect(() => {
    if (!lineId || cut <= 0) return;
    const t = setTimeout(() => {
      api<TradeOff>(`/api/budgets/${b.month}/trade-off?lineId=${lineId}&cut=${cut}`).then((r) => { setResult(r); setError(""); }).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [b.month, lineId, cut]);

  async function apply() {
    try {
      await api(`/api/budgets/${b.month}/trade-off`, { body: { lineId, cut } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!line) return null;
  const now = result?.monthsNow ?? 0;
  const withCut = result?.monthsWithCut ?? 0;
  // Headline: what the cut buys; the line picker, slider and comparison open on hover or click.
  return (
    <ExpandCard hover>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Trade-off</h2>
        <span className="text-sm font-medium text-blue">−{formatTaka(cut)} / month</span>
      </div>
      <p className="mt-1 text-[13px] text-nav">
        Cut {line.name}{result ? <> → emergency fund full in <b>{withCut} months</b> instead of {now}</> : ""}
      </p>
      <ExpandLink label="Choose the line and amount" hideLabel="Show less" className="mt-2" />
      <WhenOpen>
      <Picker variant="field" label="Line to cut" value={lineId} onChange={(v) => { setLineId(v); setResult(null); const l = options.find((x) => x.id === v); if (l) setCut(Math.min(cut, l.planned)); }} buttonClassName="mt-3 !h-9" options={options.map((l) => ({ value: l.id, label: `${l.name} · ${l.plannedText}` }))} />
      <input type="range" min={100} max={Math.max(100, line.planned)} step={100} value={cut} onChange={(e) => setCut(Number(e.target.value))} className="mt-4 w-full accent-ink" aria-label="Monthly cut" />
      {result && (
        <div className="mt-3 space-y-2 text-xs">
          <p className="grid grid-cols-[64px_1fr_70px] items-center gap-2"><span className="text-secondary">Now</span><span className="h-2 rounded-full bg-muted" /><b>{now} months</b></p>
          <p className="grid grid-cols-[64px_1fr_70px] items-center gap-2"><span className="text-secondary">With cut</span><span className="h-2 rounded-full bg-ink" style={{ width: `${(withCut / Math.max(1, now)) * 100}%` }} /><b>{withCut} months</b></p>
          <p className="pt-1 text-nav">{result.message}</p>
        </div>
      )}
      </WhenOpen>
      {error && <p className="mt-2 text-xs text-red">{error}</p>}
      <Button size="sm" variant="soft" icon="shield" className="mt-3 w-full" onClick={apply} disabled={!result}>Move it to the emergency fund</Button>
    </ExpandCard>
  );
}
