"use client";
// Life-Stage Onboarding wizard (Figma 03). Every "Continue" saves the step with
// PATCH /api/assessment/:version, the server re-classifies the life stage, and the right-hand
// Financial Snapshot updates live (POST /api/assessment/classify, nothing saved) while you type.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { DebtsStep, GoalsStep, HouseholdStep, HousingStep, IncomeStep, ObligationsStep, SavingsStep } from "./StepForms";
import { SECTIONS, STEP_NAMES, type Answers, type Assessment, type Comparison, type Preview, type Version } from "./types";
import { Picker } from "@/components/ui/Picker";

/** Older versions were saved before "sources" and "land" existed. */
function normalise(a: Answers): Answers {
  return { ...a, income: { ...a.income, sources: a.income.sources ?? [] }, savings: { ...a.savings, land: a.savings.land ?? 0 } };
}

export function Wizard({ initial, versions: initialVersions, walletTotal }: { initial: Assessment | null; versions: Version[]; walletTotal: number }) {
  const router = useRouter();
  const [a, setA] = useState(initial);
  const [versions, setVersions] = useState(initialVersions);
  const [answers, setAnswers] = useState<Answers | null>(initial ? normalise(initial.answers) : null);
  const [view, setView] = useState(initial?.status === "draft" ? initial.step : 1);
  const [live, setLive] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [comparing, setComparing] = useState(false);
  const draft = a?.status === "draft";

  // Live snapshot: re-classify the answers on screen (debounced). Invalid half-typed answers are ignored.
  useEffect(() => {
    if (!answers || !draft) return;
    const t = setTimeout(() => {
      api<Preview>("/api/assessment/classify", { body: answers }).then(setLive).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [answers, draft]);

  async function refreshVersions() {
    setVersions(await api<Version[]>("/api/assessment/versions"));
  }

  /** Start a new draft version (copies the latest answers). */
  async function start() {
    setBusy(true);
    setError("");
    try {
      const fresh = await api<Assessment>("/api/assessment", { method: "POST" });
      setA(fresh);
      setAnswers(normalise(fresh.answers));
      setView(1);
      setLive(null);
      await refreshVersions();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Save the section shown on screen. Returns false when the server rejected it. */
  async function saveCurrent(): Promise<boolean> {
    if (!a || !answers) return false;
    const section = SECTIONS[view - 1];
    try {
      const saved = await api<Assessment>(`/api/assessment/${a.version}`, { method: "PATCH", body: { step: view, answers: { [section]: answers[section] } } });
      setA(saved);
      setError("");
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  }

  async function next() {
    setBusy(true);
    if (await saveCurrent()) {
      if (view < 7) setView(view + 1);
      else {
        try {
          const final = await api<Assessment>(`/api/assessment/${a!.version}/submit`, { method: "POST" });
          setA(final);
          setLive(null);
          await refreshVersions();
          router.refresh(); // the sidebar shows the new life stage
        } catch (err) {
          setError((err as Error).message);
        }
      }
    }
    setBusy(false);
  }

  async function saveAndExit() {
    if (draft) await saveCurrent();
    router.push("/transactions");
  }

  // What the snapshot panel shows: the live preview while editing, else the saved version.
  const shown = live ?? a;
  const set = <K extends keyof Answers>(key: K) => (v: Answers[K]) => setAnswers({ ...answers!, [key]: v });

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <Link href="/transactions" className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px] bg-ink text-white"><Icon name="trending-up" size={20} /></span>
          <span className="text-xl font-semibold">LifeLedger</span>
        </Link>
        <p className="hidden items-center gap-2 text-xs text-secondary md:flex"><Icon name="lock" size={14} />Financial assessment · about 6 minutes · saved as you go</p>
        <Button onClick={saveAndExit}>Save &amp; exit</Button>
      </header>

      <ol className="mt-6 flex gap-3 overflow-x-auto rounded-full bg-card px-5 py-3 text-[13px] [scrollbar-width:none]">
        {STEP_NAMES.map((s, i) => {
          const n = i + 1;
          const reached = a ? (a.status === "final" ? 8 : a.step) : 0;
          const state = n === view && draft ? "now" : n < reached || (a?.status === "final") ? "done" : "todo";
          return (
            <li key={s} className="flex shrink-0 items-center gap-2">
              <button type="button" disabled={!draft || n > reached} onClick={() => setView(n)} className="flex items-center gap-2 disabled:cursor-default">
                <span className={cx("grid size-7 place-items-center rounded-full text-xs font-semibold", state === "done" ? "bg-green text-white" : state === "now" ? "bg-ink text-white" : "bg-white text-secondary")}>
                  {state === "done" ? <Icon name="check" size={14} /> : n}
                </span>
                <span className={cx(state === "todo" ? "text-secondary" : "font-medium")}>{s}</span>
              </button>
              {n < STEP_NAMES.length && <span className={cx("mx-1 hidden h-px w-6 xl:block", state === "done" ? "bg-ink" : "bg-line")} />}
            </li>
          );
        })}
      </ol>

      {!a || !answers ? (
        <Card className="mt-6 grid place-items-center gap-3 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-[16px] bg-white"><Icon name="milestone" size={26} /></span>
          <h1 className="text-2xl font-bold">Let&apos;s understand your life first</h1>
          <p className="max-w-md text-sm text-secondary">Seven short steps about your income, family, home, bills, savings, debts and goals. We detect your life stage and build your plan from it.</p>
          <Button variant="primary" icon="arrow-right" onClick={start} disabled={busy}>Start the assessment</Button>
          {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        </Card>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_460px]">
          {draft ? (
            <Card className="!p-6 sm:!p-8">
              {view === 1 && <IncomeStep value={answers.income} onChange={set("income")} />}
              {view === 2 && <HouseholdStep value={answers.household} onChange={set("household")} />}
              {view === 3 && <HousingStep value={answers.housing} onChange={set("housing")} />}
              {view === 4 && <ObligationsStep value={answers.obligations} onChange={set("obligations")} />}
              {view === 5 && <SavingsStep value={answers.savings} onChange={set("savings")} walletTotal={walletTotal} />}
              {view === 6 && <DebtsStep value={answers.debts} onChange={set("debts")} />}
              {view === 7 && <GoalsStep value={answers.goals} onChange={set("goals")} />}
              {error && <p className="mt-4 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <Button type="button" icon="chevron-left" onClick={() => setView(Math.max(1, view - 1))} disabled={view === 1}>Back</Button>
                <span className="ml-auto text-xs text-secondary">Draft saved · snapshot v{a.version}</span>
                <Button variant="primary" icon={busy ? "loader" : view === 7 ? "check" : "arrow-right"} onClick={next} disabled={busy}>
                  {view === 7 ? "Finish assessment" : `Continue to ${STEP_NAMES[view].toLowerCase()}`}
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="!p-6 sm:!p-8">
              <Chip tone="green" dot>Version {a.version} · submitted</Chip>
              <h1 className="mt-3 text-[28px] font-bold leading-tight">Your plan is set up for: {a.lifeStage}</h1>
              <p className="mt-3 max-w-xl text-sm text-secondary">Your budget template, emergency-fund target, shock scenarios and insights now use this life stage. Life changes? Update the assessment — it becomes a new version and the old one stays for comparison.</p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                {STEP_NAMES.map((s) => <p key={s} className="flex items-center gap-2 rounded-[14px] bg-white px-4 py-3 text-sm"><Icon name="circle-check" size={17} className="text-green" />{s}</p>)}
              </div>
              {error && <p className="mt-4 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="primary" icon="refresh" onClick={start} disabled={busy}>Update my assessment</Button>
                <Button variant="soft" icon="shield" href="/emergency-fund">See my emergency fund</Button>
              </div>
            </Card>
          )}

          {shown && <SnapshotPanel shown={shown} version={a.version} status={a.status} reEvalNote={a.reEvalNote} canCompare={versions.length > 1} onCompare={() => setComparing(true)} />}
        </div>
      )}
      <p className="mt-6 flex items-center gap-2 text-xs text-secondary"><Icon name="shield" size={14} />Private by default — counsellors and household members only see what you choose to share.</p>
      {comparing && a && <CompareModal versions={versions} current={a.version} onClose={() => setComparing(false)} />}
    </>
  );
}

function SnapshotPanel({ shown, version, status, reEvalNote, canCompare, onCompare }: { shown: Preview; version: number; status: string; reEvalNote: string | null; canCompare: boolean; onCompare: () => void }) {
  const s = shown.snapshot;
  return (
    <Card className="!p-7">
      <div className="flex items-center justify-between"><div><h2 className="text-lg font-semibold">Live financial snapshot</h2><p className="text-xs text-secondary">Updates as you answer</p></div><Chip dot>v{version} · {status}</Chip></div>
      <div className="hero mt-4 rounded-inner p-5">
        <p className="caption !text-secondary">Detected life stage</p>
        <p className="mt-2 flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-ink text-white"><Icon name="briefcase" size={20} /></span>
          <span><b className="block text-xl">{shown.lifeStage}</b><span className="text-xs text-nav">{shown.lifeStageDetail}</span></span>
        </p>
        {reEvalNote && <p className="mt-3 flex gap-2 rounded-[14px] bg-white p-3 text-xs text-nav"><Icon name="refresh" size={15} className="shrink-0 text-amber" />{reEvalNote}</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Net worth" value={s.netWorthText} sub={s.netWorthNote} />
        <Tile label="Committed / month" value={s.committedText} sub="Rent, bills, EMI, support" />
        <Tile label="Free cash flow" value={s.freeCashFlowText} sub={`On a ${s.safeBaselineText} safe baseline`} tone={s.freeCashFlow < 0 ? "text-red" : undefined} />
        <Tile label="Dependency load" value={`${s.dependents} ${s.dependents === 1 ? "person" : "people"}`} sub={s.dependencyNote} />
      </div>
      <p className="mt-3 rounded-[14px] bg-white px-4 py-3 text-xs text-nav">Emergency target: <b>{s.emergencyTarget.months} months · {s.emergencyTarget.amountText}</b></p>
      <h3 className="mt-5 text-[15px] font-semibold">Your top 3 priorities</h3>
      <ol className="mt-2 space-y-3">
        {shown.priorities.map((p, i) => (
          <li key={p.title} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{i + 1}</span><span><b className="block text-sm">{p.title}</b><span className="text-xs text-secondary">{p.detail}</span></span></li>
        ))}
      </ol>
      {canCompare && (
        <button type="button" onClick={onCompare} className="mt-4 flex w-full items-center justify-between rounded-[14px] bg-white px-4 py-3 text-[13px] hover:bg-active">
          <span className="flex items-center gap-2"><Icon name="clock" size={15} />Compare snapshots over time</span><Icon name="chevron-right" size={15} />
        </button>
      )}
      <Button variant="soft" icon="arrow-right" href="/budget" className="mt-3 w-full">See the budget this builds</Button>
    </Card>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="rounded-inner bg-white p-4">
      <p className="text-xs text-secondary">{label}</p>
      <p className={cx("num mt-1 text-xl font-bold", tone)}>{value}</p>
      <p className="mt-1 text-[11px] text-secondary">{sub}</p>
    </div>
  );
}

/** Side-by-side comparison of two saved versions (GET /api/assessment/compare). */
function CompareModal({ versions, current, onClose }: { versions: Version[]; current: number; onClose: () => void }) {
  const older = versions.find((v) => v.version < current)?.version ?? versions.at(-1)!.version;
  const [from, setFrom] = useState(older);
  const [to, setTo] = useState(current);
  const [result, setResult] = useState<Comparison | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Comparison>(`/api/assessment/compare?from=${from}&to=${to}`).then((r) => { setResult(r); setError(""); }).catch((e) => setError(e.message));
  }, [from, to]);

  const label = (v: Version) => `v${v.version} · ${new Date(v.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · ${v.status}`;
  return (
    <Modal title="Compare snapshots" onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Picker variant="field" label="Earlier snapshot" value={from} onChange={(v) => setFrom(Number(v))} className="!w-auto flex-1" options={versions.map((v) => ({ value: String(v.version), label: label(v) }))} />
        <Icon name="arrow-right" size={16} />
        <Picker variant="field" label="Later snapshot" value={to} onChange={(v) => setTo(Number(v))} className="!w-auto flex-1" options={versions.map((v) => ({ value: String(v.version), label: label(v) }))} />
      </div>
      {error && <p className="mt-4 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {result && (
        <div className="mt-4 divide-y divide-line rounded-inner border border-line">
          {result.rows.map((r) => (
            <div key={r.field} className={cx("grid grid-cols-[1fr_1fr_1fr] gap-3 px-4 py-3 text-sm", r.changed && "bg-amber-bg/50")}>
              <b>{r.field}</b><span className="text-secondary">{r.before}</span><span className={cx(r.changed && "font-semibold")}>{r.after}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
