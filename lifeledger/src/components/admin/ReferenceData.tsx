"use client";
// Admin reference data for Module 3 (common workflow): tax-year rules, investment options and providers,
// the MFS cash-out fee table, life-event templates and the AI assistant's daily limit. Nothing here is hardcoded:
// the planners read these rows from the database.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as householdService from "@/server/modules/household/service";
import type * as lifeService from "@/server/modules/lifeevents/service";
import type * as taxService from "@/server/modules/tax/service";
import { Picker } from "@/components/ui/Picker";

type TaxData = Awaited<ReturnType<typeof taxService.adminData>>;
type Year = TaxData["years"][number];
type Option = TaxData["options"][number];
type Fee = Awaited<ReturnType<typeof householdService.listFees>>[number];
type Template = Awaited<ReturnType<typeof lifeService.templates>>[number];
type Slab = { width: number | null; ratePct: number };

const small = cx(inputClass, "!h-9 text-[13px]");
// Readable names for the NBR keys stored in the tax year's JSON.
const CATEGORY_LABEL: Record<string, string> = { GENERAL: "General", WOMAN_SENIOR: "Women & 65+", DISABLED: "Disabled", FREEDOM_FIGHTER: "Freedom fighter" };
const AREA_LABEL: Record<string, string> = { DHAKA_CTG: "Dhaka / Chattogram", OTHER_CITY: "Other city", ELSEWHERE: "Elsewhere" };

export function TaxYearCard({ years }: { years: Year[] }) {
  const [id, setId] = useState(years.find((y) => y.active)?.id ?? years[0]?.id);
  const { run, busy, error } = useAction();
  const year = years.find((y) => y.id === id);
  if (!year) return <Card><p className="text-sm text-secondary">No tax years yet.</p></Card>;
  // years come newest first; the next one starts the July after the newest.
  const next = Number(years[0].label.slice(0, 4)) + 1;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Tax year rules</h2>
        <div className="flex flex-wrap gap-1.5">
          {years.map((y) => (
            <button key={y.id} onClick={() => setId(y.id)} className={cx("rounded-full px-3 py-1.5 text-xs font-semibold", y.id === id ? "bg-ink text-white" : "bg-white text-nav")}>FY {y.label}{y.active && " · active"}</button>
          ))}
          <Button size="sm" icon="plus" disabled={busy} onClick={() => run(() => api("/api/admin/tax/years", { method: "POST" }))}>Add FY {next}-{String((next + 1) % 100).padStart(2, "0")}</Button>
        </div>
      </div>
      <p className="mt-1 text-xs text-secondary">A new year starts as a copy of the newest one: change what the Finance Act changed. Planners use the year that matches today&apos;s date (July–June).</p>
      <Notice className="mt-2">{error}</Notice>
      <YearForm key={year.id} year={year} />
    </Card>
  );
}

function YearForm({ year }: { year: Year }) {
  const [taxFree, setTaxFree] = useState(year.taxFree as Record<string, number>);
  const [minimumTax, setMinimumTax] = useState(year.minimumTax as Record<string, number>);
  const [slabs, setSlabs] = useState(year.slabs as Slab[]);
  const [rest, setRest] = useState({ salaryExemptCap: String(year.salaryExemptCap), rebateIncomePct: String(year.rebateIncomePct), rebateInvestPct: String(year.rebateInvestPct), rebateCap: String(year.rebateCap), inflationPct: String(year.inflationPct) });
  const [freelanceExempt, setFreelanceExempt] = useState(year.freelanceExempt);
  const [saved, setSaved] = useState("");
  const { run, busy, error } = useAction();

  function save() {
    setSaved("");
    const body = {
      taxFree, minimumTax, slabs, salaryExemptCap: rest.salaryExemptCap, rebateCap: rest.rebateCap,
      rebateIncomePct: Number(rest.rebateIncomePct), rebateInvestPct: Number(rest.rebateInvestPct), inflationPct: Number(rest.inflationPct), freelanceExempt,
    };
    run(() => api(`/api/admin/tax/years/${year.id}`, { method: "PATCH", body }), () => setSaved("Saved — every tax estimate now uses these rules."));
  }
  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-inner bg-white p-4">
          <p className="caption">Tax-free income by category (৳)</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {Object.entries(taxFree).map(([k, v]) => (
              <Field key={k} label={CATEGORY_LABEL[k] ?? k}><input className={small} type="number" value={v} onChange={(e) => setTaxFree({ ...taxFree, [k]: Number(e.target.value) })} /></Field>
            ))}
          </div>
          <p className="caption mt-4">Minimum tax by area (৳)</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {Object.entries(minimumTax).map(([k, v]) => (
              <Field key={k} label={AREA_LABEL[k] ?? k}><input className={small} type="number" value={v} onChange={(e) => setMinimumTax({ ...minimumTax, [k]: Number(e.target.value) })} /></Field>
            ))}
          </div>
        </div>
        <div className="rounded-inner bg-white p-4">
          <p className="caption">Slabs after the tax-free part</p>
          <div className="mt-2 space-y-1.5">
            {slabs.map((s, i) => (
              <div key={i} className="flex items-center gap-2 text-[13px]">
                <span className="w-14 text-secondary">Next</span>
                <input className={cx(small, "!w-auto min-w-0 flex-1")} type="number" placeholder="the rest" value={s.width ?? ""} onChange={(e) => setSlabs(slabs.map((x, k) => (k === i ? { ...x, width: e.target.value === "" ? null : Number(e.target.value) } : x)))} aria-label={`Slab ${i + 1} width`} />
                <span>at</span>
                <input className={cx(small, "!w-16 shrink-0")} type="number" value={s.ratePct} onChange={(e) => setSlabs(slabs.map((x, k) => (k === i ? { ...x, ratePct: Number(e.target.value) } : x)))} aria-label={`Slab ${i + 1} rate`} />%
                <button className="grid size-7 place-items-center rounded-full text-muted hover:text-red" aria-label="Remove slab" onClick={() => setSlabs(slabs.filter((_, k) => k !== i))}><Icon name="x" size={13} /></button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon="plus" className="mt-1" onClick={() => setSlabs([...slabs, { width: null, ratePct: 30 }])}>Add slab</Button>
          <p className="mt-1 text-[11px] text-secondary">Leave the last width empty: it covers the rest of the income.</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Field label="Salary exemption cap (৳)"><input className={small} value={rest.salaryExemptCap} onChange={(e) => setRest({ ...rest, salaryExemptCap: e.target.value })} /></Field>
        <Field label="Rebate: % of income"><input className={small} type="number" value={rest.rebateIncomePct} onChange={(e) => setRest({ ...rest, rebateIncomePct: e.target.value })} /></Field>
        <Field label="Rebate: % of investment"><input className={small} type="number" value={rest.rebateInvestPct} onChange={(e) => setRest({ ...rest, rebateInvestPct: e.target.value })} /></Field>
        <Field label="Rebate cap (৳)"><input className={small} value={rest.rebateCap} onChange={(e) => setRest({ ...rest, rebateCap: e.target.value })} /></Field>
        <Field label="Inflation (%)"><input className={small} type="number" value={rest.inflationPct} onChange={(e) => setRest({ ...rest, inflationPct: e.target.value })} /></Field>
      </div>
      <label className="flex items-start gap-2.5 rounded-inner bg-white p-4 text-[13px]">
        <input type="checkbox" className="mt-0.5 size-4 accent-ink" checked={freelanceExempt} onChange={(e) => setFreelanceExempt(e.target.checked)} />
        <span><b className="block font-semibold">Freelance income can be tax-free this year</b><span className="text-secondary">Individual income from IT-enabled services, received through a bank. Users who qualify claim it on their tax profile.</span></span>
      </label>
      <Notice>{error}</Notice>
      <Notice tone="green">{saved}</Notice>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon="check" disabled={busy} onClick={save}>Save FY {year.label}</Button>
        {!year.active && <Button icon="star" disabled={busy} onClick={() => run(() => api(`/api/admin/tax/years/${year.id}`, { method: "PATCH", body: { active: true } }))}>Make it the current year</Button>}
      </div>
    </div>
  );
}

export function OptionsCard({ options }: { options: Option[] }) {
  const { run, busy, error } = useAction();
  const [adding, setAdding] = useState<string | null>(null);
  const [provider, setProvider] = useState({ name: "", channel: "", rateText: "", minAmount: "", lockIn: "", documents: "NID, TIN", link: "" });
  function addProvider(optionKey: string) {
    const body = { ...provider, optionKey, documents: provider.documents.split(",").map((d) => d.trim()).filter(Boolean), link: provider.link || undefined };
    run(() => api("/api/admin/tax/providers", { body }), () => setAdding(null));
  }
  return (
    <Card>
      <h2 className="text-lg font-semibold">Investment options &amp; where to buy</h2>
      <Notice className="mt-3">{error}</Notice>
      <div className="mt-3 space-y-2">
        {options.map((o) => (
          <details key={o.key} className="rounded-inner bg-white p-4">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
              <b className="flex-1">{o.name}</b>
              {o.rebateEligible && <Chip tone="green">Rebate</Chip>}
              <span className="text-xs text-secondary">{o.returnMinPct}–{o.returnMaxPct}% · {o.risk.toLowerCase()} · {o.providers.length} provider{o.providers.length === 1 ? "" : "s"}</span>
            </summary>
            <OptionForm option={o} />
            <ul className="mt-3 space-y-1.5">
              {o.providers.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-[12px] bg-card px-3 py-2 text-[13px]">
                  <span className="min-w-0 flex-1"><b>{p.name}</b> · {p.channel} · {p.rateText} · from ৳{p.minAmount} · {p.lockIn}</span>
                  <button className="grid size-7 place-items-center rounded-full text-muted hover:text-red" aria-label={`Delete ${p.name}`} disabled={busy} onClick={() => confirm(`Remove ${p.name}?`) && run(() => api(`/api/admin/tax/providers/${p.id}`, { method: "DELETE" }))}><Icon name="trash" size={13} /></button>
                </li>
              ))}
            </ul>
            {adding === o.key ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {(["name", "channel", "rateText", "minAmount", "lockIn", "documents", "link"] as const).map((k) => (
                  <input key={k} className={small} placeholder={{ name: "Provider", channel: "Branch / app", rateText: "9.5% a year", minAmount: "Minimum ৳", lockIn: "5 years", documents: "Documents, comma-separated", link: "https://…" }[k]} value={provider[k]} onChange={(e) => setProvider({ ...provider, [k]: e.target.value })} />
                ))}
                <Button size="sm" variant="primary" icon="check" disabled={busy} onClick={() => addProvider(o.key)}>Add provider</Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" icon="plus" className="mt-2" onClick={() => setAdding(o.key)}>Add a provider</Button>
            )}
          </details>
        ))}
      </div>
    </Card>
  );
}

function OptionForm({ option }: { option: Option }) {
  const [f, setF] = useState({ returnMinPct: String(option.returnMinPct), returnMaxPct: String(option.returnMaxPct), annualCap: option.annualCap === null ? "" : String(option.annualCap), lockIn: option.lockIn });
  const { run, busy, error } = useAction();
  function save() {
    run(() => api(`/api/admin/tax/options/${option.key}`, { method: "PATCH", body: { returnMinPct: Number(f.returnMinPct), returnMaxPct: Number(f.returnMaxPct), annualCap: f.annualCap === "" ? null : f.annualCap, lockIn: f.lockIn } }));
  }
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <Field label="Return from (%)"><input className={cx(small, "w-24")} value={f.returnMinPct} onChange={(e) => setF({ ...f, returnMinPct: e.target.value })} /></Field>
      <Field label="to (%)"><input className={cx(small, "w-24")} value={f.returnMaxPct} onChange={(e) => setF({ ...f, returnMaxPct: e.target.value })} /></Field>
      <Field label="Rebate cap a year (৳)"><input className={cx(small, "w-36")} placeholder="none" value={f.annualCap} onChange={(e) => setF({ ...f, annualCap: e.target.value })} /></Field>
      <Field label="Lock-in"><input className={cx(small, "w-32")} value={f.lockIn} onChange={(e) => setF({ ...f, lockIn: e.target.value })} /></Field>
      <Button size="sm" variant="soft" icon="check" disabled={busy} onClick={save}>Save</Button>
      {error && <Notice className="w-full">{error}</Notice>}
    </div>
  );
}

export function FeesCard({ fees }: { fees: Fee[] }) {
  const [f, setF] = useState({ provider: "bKash", method: "AGENT", upTo: "", ratePct: "", fixed: "0", note: "" });
  const { run, busy, error } = useAction();
  function add(e: React.FormEvent) {
    e.preventDefault();
    run(() => api("/api/admin/mfs-fees", { body: { ...f, upTo: f.upTo === "" ? null : f.upTo, ratePct: Number(f.ratePct), note: f.note || undefined } }), () => setF({ ...f, upTo: "", ratePct: "", note: "" }));
  }
  return (
    <Card>
      <h2 className="text-lg font-semibold">MFS cash-out fees</h2>
      <p className="text-xs text-secondary">Used by the cash-out optimizer on the Income &amp; Remittance page</p>
      <div className="mt-3 overflow-x-auto rounded-inner bg-white">
        <table className="w-full min-w-[480px] text-left text-[13px]">
          <thead className="text-xs text-secondary"><tr><th className="px-3 py-2">Provider</th><th className="px-3 py-2">Way</th><th className="px-3 py-2 text-right">Up to</th><th className="px-3 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Fixed</th><th /></tr></thead>
          <tbody>
            {fees.map((x) => (
              <tr key={x.id} className="border-t border-line">
                <td className="px-3 py-2 font-medium">{x.provider}</td>
                <td className="px-3 py-2">{x.methodLabel}{x.note && <span className="block text-[11px] text-secondary">{x.note}</span>}</td>
                <td className="px-3 py-2 text-right">{x.upToText}</td>
                <td className="px-3 py-2 text-right">{x.ratePct}%</td>
                <td className="px-3 py-2 text-right">{x.fixedText}</td>
                <td className="px-2 py-2"><button className="grid size-7 place-items-center rounded-full text-muted hover:text-red" aria-label="Delete fee" disabled={busy} onClick={() => run(() => api(`/api/admin/mfs-fees/${x.id}`, { method: "DELETE" }))}><Icon name="trash" size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={add} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
        <input className={small} value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} aria-label="Provider" required />
        <Picker variant="field" label="Way" value={f.method} onChange={(v) => setF({ ...f, method: v })} buttonClassName="!h-9 text-[13px]"
          options={[{ value: "AGENT", label: "Agent" }, { value: "ATM", label: "ATM" }, { value: "BANK_TRANSFER", label: "To bank" }]} />
        <input className={small} placeholder="Up to ৳ (blank = any)" value={f.upTo} onChange={(e) => setF({ ...f, upTo: e.target.value })} aria-label="Up to" />
        <input className={small} placeholder="Rate %" value={f.ratePct} onChange={(e) => setF({ ...f, ratePct: e.target.value })} aria-label="Rate" required />
        <input className={small} placeholder="Fixed ৳" value={f.fixed} onChange={(e) => setF({ ...f, fixed: e.target.value })} aria-label="Fixed fee" />
        <Button size="sm" variant="primary" icon="plus" disabled={busy}>Add tier</Button>
      </form>
      <Notice className="mt-2">{error}</Notice>
    </Card>
  );
}

export function TemplatesCard({ templates }: { templates: Template[] }) {
  return (
    <Card>
      <h2 className="text-lg font-semibold">Life-event templates</h2>
      <p className="text-xs text-secondary">The starting costs (today&apos;s prices) users see when they plan an event</p>
      <div className="mt-3 space-y-2">
        {templates.map((t) => <TemplateForm key={t.type} t={t} />)}
      </div>
    </Card>
  );
}

function TemplateForm({ t }: { t: Template }) {
  const [parts, setParts] = useState(t.components);
  const [monthly, setMonthly] = useState(String(t.monthlyCost));
  const { run, busy, error } = useAction();
  return (
    <details className="rounded-inner bg-white p-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm"><Icon name={t.icon} size={16} /><b className="flex-1">{t.name}</b><span className="text-xs text-secondary">{t.components.length} parts · {t.monthlyCostText}/month after</span></summary>
      <div className="mt-3 space-y-1.5">
        {parts.map((p, i) => (
          <div key={i} className="flex gap-2">
            <input className={cx(small, "flex-1")} value={p.label} onChange={(e) => setParts(parts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} aria-label="Part" />
            <input className={cx(small, "w-32 text-right")} type="number" value={p.amount} onChange={(e) => setParts(parts.map((x, k) => (k === i ? { ...x, amount: Number(e.target.value) } : x)))} aria-label="Amount" />
            <button className="grid size-9 place-items-center text-muted hover:text-red" aria-label="Remove part" onClick={() => setParts(parts.filter((_, k) => k !== i))}><Icon name="x" size={13} /></button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Button size="sm" variant="ghost" icon="plus" onClick={() => setParts([...parts, { label: "New part", amount: 0 }])}>Add part</Button>
        <Field label="Monthly cost after (৳)"><input className={cx(small, "w-32")} value={monthly} onChange={(e) => setMonthly(e.target.value)} /></Field>
        <Button size="sm" variant="soft" icon="check" disabled={busy} onClick={() => run(() => api(`/api/admin/life-events/${t.type}`, { method: "PATCH", body: { components: parts, monthlyCost: monthly } }))}>Save</Button>
      </div>
      <Notice className="mt-2">{error}</Notice>
    </details>
  );
}

export function AssistantLimitCard({ limit, mode }: { limit: number; mode: string }) {
  const [value, setValue] = useState(String(limit));
  const [saved, setSaved] = useState("");
  const { run, busy, error } = useAction();
  return (
    <Card>
      <h2 className="text-lg font-semibold">AI Money Assistant</h2>
      <p className="mt-1 text-xs text-secondary">Mode: {mode === "live" ? "Gemini (live)" : "offline answers (mock)"} — set AI_MODE and GEMINI_API_KEY on the server</p>
      <div className="mt-3 flex items-end gap-2">
        <Field label="Questions per user per day"><input className={cx(inputClass, "!w-28 shrink-0")} type="number" min={1} max={200} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        <Button variant="primary" icon="check" disabled={busy} onClick={() => run(() => api("/api/admin/assistant", { method: "PATCH", body: { dailyLimit: Number(value) } }), () => setSaved("Saved."))}>Save</Button>
      </div>
      <Notice className="mt-2">{error}</Notice>
      <Notice tone="green" className="mt-2">{saved}</Notice>
    </Card>
  );
}
