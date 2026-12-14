"use client";
// The month's plan: KPIs, the plan in priority order (lock / edit a line), unplanned spending, and the
// side cards (rebalancer, catch-up, surplus, trade-off). Every change calls the REST API, then the page refreshes.
// In Simple view each priority group is one summary row (click to open its lines); over-budget lines always show.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { formatTaka } from "@/server/core/money";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice, cx } from "@/components/ui/primitives";
import { useHeightTransition, useViewState } from "@/components/ui/Reveal";
import { useAction } from "@/components/ui/useAction";
import { BudgetSide } from "./BudgetSide";
import type { Budget, Line, Preview, WalletOption } from "./types";

export function BudgetView({ budget: b, preview, templates, wallets }: { budget: Budget; preview: Preview | null; templates: string[]; wallets: WalletOption[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Line | null>(null);
  const [error, setError] = useState("");
  // Which priority groups are open. Detailed view opens all of them; Simple view starts with all closed.
  const [openGroups, setOpenGroups] = useViewState((mode) => new Set<number>(mode === "detailed" ? b.groups.map((g) => g.no) : []));
  const groupsRef = useHeightTransition<HTMLDivElement>(openGroups); // opening a group slides the list longer
  function toggleGroup(no: number) {
    const next = new Set(openGroups);
    if (next.has(no)) next.delete(no); else next.add(no);
    setOpenGroups(next);
  }

  async function toggleLock(l: Line) {
    setError("");
    try {
      await api(`/api/budgets/${b.month}/lines/${l.id}`, { method: "PATCH", body: { locked: !l.locked } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Kpi label="Expected income" value={b.expectedIncomeText} sub={b.incomeNote} />
        <Kpi label="Planned" value={b.plannedText} sub={b.left < 0 ? `${b.leftText} — over the expected income` : `${b.leftText} left to allocate`} warn={b.left < 0} />
        <Kpi label="Spent so far" value={b.spentText} sub={`${b.spentPercent}% of plan · ${b.daysLeft} days left`} />
        <Kpi label="Daily allowance" value={`${b.dailyAllowanceText} / day`} sub="Day-to-day lines ÷ days left" chip={b.prevDailyAllowanceText ? `Rebalanced · was ${b.prevDailyAllowanceText}` : undefined} />
      </div>
      {b.baselineNote && <p className="mt-3 flex gap-2 rounded-inner bg-amber-bg px-4 py-3 text-[13px] text-amber"><Icon name="info" size={16} className="mt-0.5 shrink-0" />{b.baselineNote}</p>}
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_384px]">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Plan, in priority order</h2>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="blue" dot>Locked = non-negotiable · cuts ≤ {b.maxCutPct}%</Chip>
              <TemplatePicker month={b.month} current={b.template} templates={templates} />
            </div>
          </div>
          <div ref={groupsRef} className="mt-2">
            {b.groups.map((g) => {
              const open = openGroups.has(g.no);
              const planned = g.lines.reduce((sum, l) => sum + l.planned, 0);
              const spent = g.lines.reduce((sum, l) => sum + l.spent, 0);
              const over = g.lines.filter((l) => l.state === "over");
              // Closed group: only its over-budget lines are listed under the summary row.
              const shown = open ? g.lines : over;
              return (
              <div key={g.no} className="mt-3">
                <button onClick={() => toggleGroup(g.no)} aria-expanded={open} className="flex w-full items-center gap-3 rounded-[12px] py-1 text-left hover:bg-white/60">
                  <span className="caption min-w-0 flex-1 truncate">{g.no} · {g.name}</span>
                  {!open && (
                    <>
                      {over.length > 0 && <Chip tone="red">{over.length} over</Chip>}
                      <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-white sm:block">
                        <span className={cx("block h-full rounded-full", spent > planned ? "bg-red" : "bg-ink")} style={{ width: `${planned > 0 ? Math.min(100, (spent / planned) * 100) : 0}%` }} />
                      </span>
                      <span className={cx("num whitespace-nowrap text-[13px]", spent > planned && "text-red")}>{taka(spent)} / {taka(planned)}</span>
                    </>
                  )}
                  <Icon name="chevron-down" size={15} className={cx("shrink-0 text-secondary transition-transform", open && "rotate-180")} />
                </button>
                {shown.map((l) => (
                  <div key={l.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(0,210px)_1fr_150px_52px]">
                    <span className="flex min-w-0 items-center gap-2.5 text-[15px]">
                      <Icon name={l.icon} size={17} className="shrink-0 text-secondary" />
                      <span className="min-w-0">
                        <span className="block truncate">{l.name}</span>
                        {l.kind !== "PLAN" && <span className="block text-[11px] text-secondary">{l.kind === "SET_ASIDE" ? "Set-aside" : "Catch-up"}{l.note ? ` · ${l.note}` : ""}</span>}
                        {l.kind === "PLAN" && l.note && <span className="block text-[11px] text-secondary">{l.note}</span>}
                      </span>
                      <button onClick={() => toggleLock(l)} className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-white" title={l.locked ? "Locked — click to unlock" : "Lock as non-negotiable"} aria-label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}>
                        <Icon name={l.locked ? "lock" : "unlock"} size={13} className={l.locked ? "text-ink" : "text-muted"} />
                      </button>
                    </span>
                    <span className="order-3 col-span-2 h-2 overflow-hidden rounded-full bg-white sm:order-none sm:col-span-1">
                      <span className={cx("block h-full rounded-full", l.state === "over" ? "bg-red" : l.state === "met" ? "bg-green" : l.state === "reserved" ? "bg-violet" : "bg-ink")} style={{ width: `${Math.max(2, Math.min(100, l.percent))}%` }} />
                    </span>
                    <button onClick={() => setEditing(l)} className={cx("num text-right text-[13px] hover:underline", l.state === "over" && "text-red")} title="Change the planned amount">
                      {l.spentText} / {l.plannedText}
                    </button>
                    <span className="hidden text-right text-xs sm:block">
                      {l.state === "met" ? <Icon name="circle-check" size={18} className="ml-auto text-green" /> : l.state === "over" ? <Chip tone="red">+{l.percent - 100}%</Chip> : <span className="text-secondary">{l.percent}%</span>}
                    </span>
                  </div>
                ))}
              </div>
              );
            })}
            {b.unplanned.length > 0 && (
              <div className="mt-3">
                <p className="caption text-red">Unplanned spending · {b.unplannedText}</p>
                {b.unplanned.map((u) => (
                  <div key={u.category} className="flex items-center justify-between py-2 text-[15px]">
                    <span className="flex items-center gap-2.5"><Icon name="circle-dashed" size={17} className="text-red" />{u.category}</span>
                    <span className="num text-[13px] text-red">{u.amountText} / ৳0</span>
                  </div>
                ))}
                <p className="text-xs text-secondary">Spent in categories with no line — the rebalancer adds a line for each.</p>
              </div>
            )}
          </div>
          <PlanFooter month={b.month} />
        </Card>
        <BudgetSide budget={b} preview={preview} wallets={wallets} />
      </div>
      {editing && <LineModal month={b.month} line={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Group totals are added up here from the lines, so they are shown as plain taka with lakh grouping (৳1,23,456). */
const taka = (n: number) => formatTaka(Math.round(n));

function Kpi({ label, value, sub, chip, warn }: { label: string; value: string; sub?: string; chip?: string; warn?: boolean }) {
  return (
    <Card className="!p-4 sm:!p-5">
      <p className="text-xs text-secondary">{label}</p>
      <p className="num mt-1 text-xl font-bold sm:text-2xl">{value}</p>
      {sub && <p className={cx("mt-1 text-xs", warn ? "text-red" : "text-secondary")}>{sub}</p>}
      {chip && <Chip tone="red" dot className="mt-2">{chip}</Chip>}
    </Card>
  );
}

/** Change what is planned for one line. */
function LineModal({ month, line, onClose }: { month: string; line: Line; onClose: () => void }) {
  const router = useRouter();
  const [planned, setPlanned] = useState(String(line.planned));
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/budgets/${month}/lines/${line.id}`, { method: "PATCH", body: { planned } });
      router.refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={line.name} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Planned this month (৳)" hint={`Spent so far ${line.spentText} — read from your transactions.`}>
          <input className={inputClass} inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} autoFocus />
        </Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" icon="check" className="w-full">Save</Button>
      </form>
    </Modal>
  );
}

/** Rebuild the plan with another life-stage template (locked lines stay locked). */
function TemplatePicker({ month, current, templates }: { month: string; current: string; templates: string[] }) {
  const { run, busy, error } = useAction();
  function change(template: string) {
    if (template === current || !confirm(`Rebuild this month's plan with the ${template} template? Your locked lines stay locked.`)) return;
    run(() => api(`/api/budgets/${month}/regenerate`, { body: { template } }));
  }
  return (
    <>
      <label className="flex h-6 items-center gap-1 rounded-full bg-white px-2.5 text-xs font-medium text-nav">
        Template
        <select value={current} disabled={busy} onChange={(e) => change(e.target.value)} className="bg-transparent font-semibold text-primary outline-none" aria-label="Budget template">
          {templates.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
      {error && <span role="alert" className="text-xs text-red">{error}</span>}
    </>
  );
}

function PlanFooter({ month }: { month: string }) {
  const { run, busy, error } = useAction();
  function remove() {
    if (!confirm("Delete this month's plan? Your transactions are not touched.")) return;
    run(() => api(`/api/budgets/${month}`, { method: "DELETE" }));
  }
  return (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3">
      {error && <Notice className="mr-auto">{error}</Notice>}
      <button onClick={remove} disabled={busy} className="flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-red"><Icon name="trash" size={14} />Delete this plan</button>
    </div>
  );
}

/** Empty state: generate the month from the assessment. */
export function NoBudget({ month, monthLabel, templates, lifeStage }: { month: string; monthLabel: string; templates: string[]; lifeStage: string }) {
  const router = useRouter();
  const [template, setTemplate] = useState(templates.includes(lifeStage) ? lifeStage : templates[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate() {
    setBusy(true);
    setError("");
    try {
      await api("/api/budgets", { body: { month, template } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card hero className="mt-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold">No budget for {monthLabel} yet</h2>
          <p className="mt-2 text-sm text-nav">
            LifeLedger builds it from your assessment and the last three months of real spending, in priority order: fixed obligations,
            essentials, emergency savings, debt, goals, then discretionary — planned on your safe baseline.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Life-stage template">
            <select className={inputClass} value={template} onChange={(e) => setTemplate(e.target.value)}>
              {templates.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Button variant="primary" icon={busy ? "loader" : "sparkles"} disabled={busy} onClick={generate}>{busy ? "Building…" : "Generate plan"}</Button>
        </div>
      </div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
    </Card>
  );
}
