"use client";
// Scenario builder (left) + analytical results (right). "Run" projects without saving; "Save" stores the
// scenario (at most three); "Compare" shows the saved ones side by side.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { RealEvent } from "./RecoveryCard";
import { ShockResults } from "./ShockResults";
import type { Compared, Current, Results, ScenarioSummary, Shock } from "./types";
import { Picker } from "@/components/ui/Picker";

const KINDS: { type: Shock["type"]; title: string; icon: string; blank: Shock }[] = [
  { type: "JOB_LOSS", title: "Job loss · income stops", icon: "briefcase", blank: { type: "JOB_LOSS", startMonth: 1, months: 3, severance: 0 } },
  { type: "INCOME_CUT", title: "Income cut", icon: "trending-up", blank: { type: "INCOME_CUT", startMonth: 1, months: 6, percent: 30 } },
  { type: "MEDICAL", title: "Medical emergency", icon: "heart-pulse", blank: { type: "MEDICAL", month: 1, bill: 50000, insurancePct: 0 } },
  { type: "REPAIR", title: "Unexpected repair", icon: "zap", blank: { type: "REPAIR", month: 1, cost: 20000 } },
  { type: "DEPENDENT", title: "New dependent", icon: "baby", blank: { type: "DEPENDENT", startMonth: 1, monthlyCost: 5000 } },
];
const kindOf = (t: Shock["type"]) => KINDS.find((k) => k.type === t)!;

export function ShockView({ scenarios, current, monthLabels, recoveryActive }: { scenarios: ScenarioSummary[]; current: Current | null; monthLabels: string[]; recoveryActive: boolean }) {
  const router = useRouter();
  const [scenarioId, setScenarioId] = useState<string | null>(current?.scenario.id ?? null);
  const [name, setName] = useState(current?.scenario.name ?? `Scenario ${"ABC"[scenarios.length] ?? "D"}`);
  const [title, setTitle] = useState(current?.scenario.title ?? "");
  const [shocks, setShocks] = useState<Shock[]>(current?.scenario.shocks ?? [KINDS[0].blank]);
  const [results, setResults] = useState<Results | null>(current?.results ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [comparing, setComparing] = useState(false);

  const edit = (i: number, patch: Partial<Shock>) => { setShocks(shocks.map((s, n) => (n === i ? ({ ...s, ...patch } as Shock) : s))); setDirty(true); };

  async function run() {
    setBusy(true); setError("");
    try { setResults(await api<Results>("/api/shock/simulate", { body: { shocks } })); setDirty(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function save() {
    setBusy(true); setError("");
    try {
      const body = { name, title: title || "Untitled scenario", shocks };
      const r = scenarioId
        ? await api<Current>(`/api/shock/scenarios/${scenarioId}`, { method: "PATCH", body })
        : await api<Current>("/api/shock/scenarios", { body });
      setResults(r.results); setDirty(false); setScenarioId(r.scenario.id);
      router.push(`/shock-simulator?id=${r.scenario.id}`);
      router.refresh();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!scenarioId || !confirm(`Delete ${name}?`)) return;
    await api(`/api/shock/scenarios/${scenarioId}`, { method: "DELETE" }).catch((e) => setError(e.message));
    router.push("/shock-simulator");
    router.refresh();
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {scenarios.map((s) => (
            <Link key={s.id} href={`/shock-simulator?id=${s.id}`} className={cx("rounded-full px-3 py-1.5 text-xs font-semibold", s.id === scenarioId ? "bg-ink text-white" : "bg-card text-nav hover:bg-active")}>{s.name.split(" · ")[0]}</Link>
          ))}
          {scenarios.length < 3 && <Link href="/shock-simulator?id=new" className="rounded-full border border-dashed border-line px-3 py-1.5 text-xs font-semibold text-secondary hover:bg-card">+ New</Link>}
          {scenarios.length > 1 && <button onClick={() => setComparing(true)} className="ml-auto flex items-center gap-1 text-xs font-semibold text-blue"><Icon name="chart-pie" size={14} />Compare {scenarios.length}</button>}
        </div>

        <Card>
          <input className="caption w-full bg-transparent !text-secondary outline-none" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} aria-label="Scenario name" />
          <input className="mt-1 w-full bg-transparent text-[17px] font-semibold outline-none placeholder:text-muted" placeholder="What happens? e.g. Contract ends + hospital bill" value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} aria-label="Scenario title" />
          <div className="mt-4 space-y-3">
            {shocks.map((s, i) => (
              <ShockCard key={i} shock={s} monthLabels={monthLabels} onChange={(p) => edit(i, p)} onRemove={shocks.length > 1 ? () => { setShocks(shocks.filter((_, n) => n !== i)); setDirty(true); } : undefined} />
            ))}
            {shocks.length < 6 && (adding ? (
              <div className="grid grid-cols-1 gap-1.5 rounded-inner border border-dashed border-line p-2">
                {KINDS.map((k) => (
                  <button key={k.type} onClick={() => { setShocks([...shocks, k.blank]); setAdding(false); setDirty(true); }} className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-sm hover:bg-white">
                    <Icon name={k.icon} size={15} className="text-red" />{k.title}
                  </button>
                ))}
              </div>
            ) : (
              <button onClick={() => setAdding(true)} className="flex w-full items-center gap-2 rounded-inner border border-dashed border-line px-4 py-3 text-xs text-secondary hover:bg-white">
                <Icon name="plus" size={14} />Add shock: job loss, income cut, medical, repair, dependent
              </button>
            ))}
          </div>
          {results && (
            <p className="mt-4 rounded-inner bg-white p-3 text-xs text-nav">
              <b className="block text-primary">Starting from your real numbers</b>
              Liquid {results.startingPoint.liquidText} · essentials, bills &amp; EMIs {results.startingPoint.needsText}/month · baseline income {results.startingPoint.baselineText}
            </p>
          )}
          {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" icon={busy ? "loader" : "zap"} disabled={busy} onClick={run}>Run</Button>
            <Button size="sm" icon="check" disabled={busy} onClick={save}>{scenarioId ? "Save changes" : "Save scenario"}</Button>
            {scenarioId && <Button size="sm" variant="ghost" icon="trash" onClick={remove} aria-label="Delete scenario">Delete</Button>}
          </div>
          {dirty && results && <p className="mt-2 text-[11px] text-amber">Changed — press Run to update the results.</p>}
        </Card>
        {!recoveryActive && <RealEvent />}
      </div>

      {results ? (
        <ShockResults results={results} scenarioId={dirty ? null : scenarioId} recoveryActive={recoveryActive} />
      ) : (
        <Card className="grid place-items-center text-center text-sm text-secondary">Add a shock and press Run to see the 12-month projection.</Card>
      )}
      {comparing && <CompareModal ids={scenarios.map((s) => s.id)} onClose={() => setComparing(false)} />}
    </div>
  );
}

/** One shock's inputs (fields depend on its type). Months count from next month. */
function ShockCard({ shock: s, monthLabels, onChange, onRemove }: { shock: Shock; monthLabels: string[]; onChange: (p: Partial<Shock>) => void; onRemove?: () => void }) {
  const k = kindOf(s.type);
  const month = (key: "startMonth" | "month", label: string) => (
    <Row label={label}>
      <Picker variant="field" label={label} value={(s as Record<string, number | string>)[key]} onChange={(v) => onChange({ [key]: Number(v) } as Partial<Shock>)} buttonClassName="!h-8 !w-40 !px-2 text-xs" options={monthLabels.map((m, i) => ({ value: String(i + 1), label: `Month ${i + 1} · ${m}` }))} />
    </Row>
  );
  const num = (key: string, label: string, suffix = "") => (
    <Row label={label}>
      <span className="flex items-center gap-1">
        <input className={`${inputClass} !h-8 !w-24 !px-2 text-right text-xs`} inputMode="numeric" value={(s as Record<string, number | string>)[key]} onChange={(e) => onChange({ [key]: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 } as Partial<Shock>)} />
        {suffix && <span className="text-xs text-secondary">{suffix}</span>}
      </span>
    </Row>
  );
  return (
    <div className="rounded-inner bg-white p-4">
      <p className="flex items-center gap-3 text-sm font-semibold">
        <span className="grid size-8 place-items-center rounded-[10px] bg-red-bg text-red"><Icon name={k.icon} size={16} /></span>
        <span className="flex-1">{k.title}</span>
        {onRemove && <button onClick={onRemove} className="grid size-7 place-items-center rounded-full hover:bg-card" aria-label={`Remove ${k.title}`}><Icon name="x" size={14} /></button>}
      </p>
      <div className="mt-3 space-y-1.5 text-xs">
        {s.type === "JOB_LOSS" && <>{month("startMonth", "Starts")}{num("months", "Duration", "months")}{num("severance", "Severance ৳")}</>}
        {s.type === "INCOME_CUT" && <>{month("startMonth", "Starts")}{num("months", "Duration", "months")}{num("percent", "Income falls by", "%")}</>}
        {s.type === "MEDICAL" && <>{month("month", "Month")}{num("bill", "Hospital bill ৳")}{num("insurancePct", "Insurance covers", "%")}</>}
        {s.type === "REPAIR" && <>{month("month", "Month")}{num("cost", "Repair cost ৳")}</>}
        {s.type === "DEPENDENT" && <>{month("startMonth", "Starts")}{num("monthlyCost", "Extra cost ৳/month")}</>}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-2"><span className="text-secondary">{label}</span>{children}</div>;
}

/** Up to three saved scenarios side by side. */
function CompareModal({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const [rows, setRows] = useState<Compared | null>(null);
  const [error, setError] = useState("");
  // Load once when the dialog opens.
  useEffect(() => {
    api<Compared>(`/api/shock/compare?ids=${ids.join(",")}`).then(setRows).catch((e) => setError(e.message));
  }, [ids]);
  const labels = rows?.[0]?.kpis.map((k) => k.label) ?? [];
  return (
    <Modal title="Compare scenarios" onClose={onClose} wide>
      {!rows && !error && <p className="text-sm text-secondary">Loading…</p>}
      {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {rows && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr><th className="py-2 text-left text-xs font-medium text-secondary" />{rows.map((r) => <th key={r.id} className="py-2 text-left"><b>{r.name}</b><span className="block text-xs font-normal text-secondary">{r.title}</span></th>)}</tr></thead>
            <tbody>
              {labels.map((label) => (
                <tr key={label} className="border-t border-line">
                  <td className="py-2 text-xs text-secondary">{label}</td>
                  {rows.map((r) => { const k = r.kpis.find((x) => x.label === label)!; return <td key={r.id} className={cx("num py-2 font-semibold", k.tone === "red" && "text-red", k.tone === "green" && "text-green")}>{k.value}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Chip tone="neutral" className="mt-4">Same starting point for each: your real liquid savings, income and monthly needs</Chip>
    </Modal>
  );
}
