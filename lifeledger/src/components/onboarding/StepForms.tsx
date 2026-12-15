"use client";
// The seven question screens of the assessment. Each one edits one section of the answers;
// the Wizard saves that section with PATCH /api/assessment/:version when the user continues.
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { formatTaka } from "@/server/core/money";
import type { Answers } from "./types";

type Props<K extends keyof Answers> = { value: Answers[K]; onChange: (v: Answers[K]) => void };

const box = "rounded-inner bg-white p-4";
const numInput = "num h-11 w-full rounded-[12px] border border-line bg-white px-3 text-[15px] outline-none focus:border-blue";

/** Segmented choice (pill buttons) used for single answers. */
function Choice<T extends string>({ options, value, onChange }: { options: { value: T; label: string; note?: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => (
        <button type="button" key={o.value} onClick={() => onChange(o.value)} className={cx("flex min-h-12 items-center gap-2 rounded-[14px] bg-white px-4 py-2 text-left text-[15px]", value === o.value && "ring-2 ring-ink")}>
          {value === o.value && <span className="grid size-5 shrink-0 place-items-center rounded-md bg-ink text-white"><Icon name="check" size={13} /></span>}
          <span>{o.label}{o.note && <span className="block text-[11px] text-secondary">{o.note}</span>}</span>
        </button>
      ))}
    </div>
  );
}

/** A taka amount field. Amounts are kept as numbers in the answers. */
function Money({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium">{label}</span>
      {hint && <span className="block text-[11px] text-secondary">{hint}</span>}
      <span className="mt-1.5 flex items-center gap-1">
        <span className="text-secondary">৳</span>
        <input className={numInput} inputMode="decimal" value={value === 0 ? "" : String(value)} placeholder="0" onChange={(e) => onChange(Number(e.target.value.replace(/[^\d.]/g, "")) || 0)} />
      </span>
    </label>
  );
}

function Title({ caption, title, text }: { caption: string; title: string; text: string }) {
  return (
    <>
      <p className="caption !text-blue">{caption}</p>
      <h1 className="mt-2 text-[26px] font-bold leading-tight sm:text-[28px]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm text-secondary">{text}</p>
    </>
  );
}

const SOURCES = ["Salary", "Freelance", "Business", "Remittance", "Family support", "Tuition / part-time"] as const;

export function IncomeStep({ value, onChange }: Props<"income">) {
  const sources = value.sources ?? [];
  const toggle = (s: (typeof SOURCES)[number]) => onChange({ ...value, sources: sources.includes(s) ? sources.filter((x) => x !== s) : [...sources, s] });
  return (
    <>
      <Title caption="Step 1 of 7 · Income & stability" title="How do you earn your money?" text="A fixed salary and an irregular freelance income need different plans. Irregular earners plan on their lowest month — the safe baseline." />
      <p className="mt-6 text-[15px] font-medium">Main income</p>
      <Choice value={value.type} onChange={(type) => onChange({ ...value, type })} options={[
        { value: "SALARY", label: "Fixed salary", note: "Same amount every month" },
        { value: "FREELANCE", label: "Freelance", note: "Upwork, Fiverr, clients" },
        { value: "BUSINESS", label: "Business", note: "Shop or own business" },
        { value: "STUDENT", label: "Student", note: "Allowance, tuition, part-time" },
      ]} />
      <p className="mt-6 text-[15px] font-medium">All the money coming in</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SOURCES.map((s) => (
          <button type="button" key={s} onClick={() => toggle(s)} className={cx("h-9 rounded-full px-3.5 text-[13px] font-medium", sources.includes(s) ? "bg-ink text-white" : "bg-white text-nav")}>{s}</button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Money label="Lowest month in the last 6 months" hint="Your safe baseline" value={value.lowestMonth} onChange={(lowestMonth) => onChange({ ...value, lowestMonth })} />
        <Money label="A typical month" value={value.typicalMonth} onChange={(typicalMonth) => onChange({ ...value, typicalMonth })} />
      </div>
    </>
  );
}

const GROUPS = [
  { key: "parents", title: "Parents", note: "Mother, father or in-laws", icon: "heart" },
  { key: "children", title: "Children", note: "Under 18 and living with you", icon: "baby" },
  { key: "siblings", title: "Siblings & others", note: "Tuition, rent or regular help", icon: "users" },
] as const;

export function HouseholdStep({ value, onChange }: Props<"household">) {
  const change = (key: (typeof GROUPS)[number]["key"], by: number) => onChange({ ...value, [key]: Math.max(0, Math.min(9, value[key] + by)) });
  const people = value.parents + value.children + value.siblings;
  return (
    <>
      <Title caption="Step 2 of 7 · Household & dependents" title="Who depends on you financially?" text="This sets your emergency-fund target and the life stage we plan for. You can change it any time — every update is saved as a new version you can compare." />
      <p className="mt-6 text-[15px] font-medium">Marital status</p>
      <Choice value={value.marital} onChange={(marital) => onChange({ ...value, marital })} options={[{ value: "Single", label: "Single" }, { value: "Married", label: "Married" }, { value: "Divorced / widowed", label: "Divorced / widowed" }]} />
      <p className="mt-6 text-[15px] font-medium">People you support with money every month</p>
      <div className="mt-2 grid gap-3 md:grid-cols-3">
        {GROUPS.map((g) => {
          const n = value[g.key];
          return (
            <div key={g.key} className={cx(box, n > 0 && "ring-2 ring-ink")}>
              <div className="flex items-center justify-between">
                <span className={cx("grid size-9 place-items-center rounded-[10px]", n > 0 ? "bg-blue-bg text-blue" : "bg-card text-secondary")}><Icon name={g.icon} size={18} /></span>
                {n > 0 && <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-medium text-white">Selected</span>}
              </div>
              <p className="mt-3 text-[15px] font-semibold">{g.title}</p>
              <p className="text-xs text-secondary">{g.note}</p>
              <div className="mt-3 flex items-center justify-between rounded-[12px] bg-card p-1.5">
                <button type="button" onClick={() => change(g.key, -1)} className="grid size-8 place-items-center rounded-lg bg-white" aria-label={`Fewer ${g.title}`}>−</button>
                <b>{n}</b>
                <button type="button" onClick={() => change(g.key, 1)} className="grid size-8 place-items-center rounded-lg bg-white" aria-label={`More ${g.title}`}>+</button>
              </div>
            </div>
          );
        })}
      </div>
      {people > 0 && (
        <div className="mt-3 max-w-sm">
          <Money label="Money you send them each month (total)" value={value.monthlySupport} onChange={(monthlySupport) => onChange({ ...value, monthlySupport })} />
        </div>
      )}
      <p className="mt-6 text-[15px] font-medium">For tax: does any of these apply to you?</p>
      <p className="text-xs text-secondary">Each one has a higher tax-free limit in the tax planner.</p>
      <Choice value={value.taxpayer ?? "GENERAL"} onChange={(taxpayer) => onChange({ ...value, taxpayer })} options={[
        { value: "GENERAL", label: "None of these" }, { value: "WOMAN_SENIOR", label: "Woman, or 65 or older" },
        { value: "DISABLED", label: "Person with a disability" }, { value: "FREEDOM_FIGHTER", label: "Gazetted freedom fighter" },
      ]} />
      <label className={cx(box, "mt-4 flex items-center justify-between gap-4")}>
        <span><b className="block text-[15px] font-medium">Do you share household costs with a partner or flatmate?</b><span className="text-xs text-secondary">We&apos;ll set up shared bills and fair splits later in Household.</span></span>
        <button type="button" onClick={() => onChange({ ...value, sharesHousehold: !value.sharesHousehold })} className={cx("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5", value.sharesHousehold ? "justify-end bg-ink" : "bg-line")} aria-label="Shares household costs" aria-pressed={value.sharesHousehold}><span className="size-6 rounded-full bg-white" /></button>
      </label>
    </>
  );
}

export function HousingStep({ value, onChange }: Props<"housing">) {
  return (
    <>
      <Title caption="Step 3 of 7 · Housing" title="Where do you live?" text="Rent is usually the biggest fixed cost, so it comes first in your budget." />
      <Choice value={value.type} onChange={(type) => onChange({ ...value, type, rent: type === "RENT" ? value.rent : 0 })} options={[
        { value: "RENT", label: "I rent" }, { value: "OWN", label: "I own my home" }, { value: "FAMILY", label: "I live with family" },
      ]} />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {value.type === "RENT" && <Money label="Monthly rent" value={value.rent} onChange={(rent) => onChange({ ...value, rent })} />}
        <label className="block">
          <span className="text-[13px] font-medium">City</span>
          <input className={cx(numInput, "mt-1.5")} value={value.city} maxLength={40} onChange={(e) => onChange({ ...value, city: e.target.value })} />
        </label>
      </div>
    </>
  );
}

export function ObligationsStep({ value, onChange }: Props<"obligations">) {
  return (
    <>
      <Title caption="Step 4 of 7 · Obligations" title="What do you have to pay every month?" text="Essentials are what you can't skip — food, transport, medicine, mobile. Your emergency fund is measured in months of these." />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Money label="Essential spending" hint="Food, transport, medicine…" value={value.essentials} onChange={(essentials) => onChange({ ...value, essentials })} />
        <Money label="Utilities & internet" hint="Electricity, gas, water, Wi-Fi" value={value.utilities} onChange={(utilities) => onChange({ ...value, utilities })} />
        <Money label="Other fixed payments" hint="Tuition, insurance, subscriptions" value={value.other} onChange={(other) => onChange({ ...value, other })} />
      </div>
    </>
  );
}

export function SavingsStep({ value, onChange, walletTotal }: Props<"savings"> & { walletTotal: number }) {
  return (
    <>
      <Title caption="Step 5 of 7 · Savings & assets" title="What do you own today?" text="Everything counts toward your net worth. Only cash, bank and mobile-wallet money counts as liquid savings for your runway." />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Money label="Emergency fund" hint="Money set aside only for emergencies" value={value.emergencyFund} onChange={(emergencyFund) => onChange({ ...value, emergencyFund })} />
        <div>
          <Money label="Cash, bank & mobile wallets" hint="bKash, Nagad, bank accounts" value={value.wallets} onChange={(wallets) => onChange({ ...value, wallets })} />
          {walletTotal > 0 && value.wallets !== walletTotal && (
            <button type="button" onClick={() => onChange({ ...value, wallets: walletTotal })} className="mt-1 text-xs font-medium text-blue hover:underline">Use my tracker balance {formatTaka(walletTotal)}</button>
          )}
        </div>
        <Money label="DPS / FDR" value={value.dps} onChange={(dps) => onChange({ ...value, dps })} />
        <Money label="Gold" hint="Today's value" value={value.gold} onChange={(gold) => onChange({ ...value, gold })} />
        <Money label="Land or property" hint="Today's value" value={value.land ?? 0} onChange={(land) => onChange({ ...value, land })} />
        <Money label="Other assets" value={value.other} onChange={(other) => onChange({ ...value, other })} />
      </div>
    </>
  );
}

export function DebtsStep({ value, onChange }: Props<"debts">) {
  const set = (i: number, patch: Partial<Answers["debts"][number]>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  return (
    <>
      <Title caption="Step 6 of 7 · Debts" title="Do you owe money to a bank or card?" text="Loans, credit cards, buy-now-pay-later. Money borrowed from friends goes in the Dhar-Dena ledger later — it doesn't count here." />
      <div className="mt-6 space-y-3">
        {value.map((d, i) => (
          <div key={i} className={cx(box, "grid gap-3 sm:grid-cols-[1.4fr_1fr_0.7fr_1fr_auto] sm:items-end")}>
            <label className="block"><span className="text-[13px] font-medium">Name</span><input className={cx(numInput, "mt-1.5")} value={d.name} maxLength={40} onChange={(e) => set(i, { name: e.target.value })} placeholder="e.g. Laptop loan" /></label>
            <Money label="Still owed" value={d.balance} onChange={(balance) => set(i, { balance })} />
            <label className="block"><span className="text-[13px] font-medium">Rate %</span><input className={cx(numInput, "mt-1.5")} inputMode="decimal" value={d.ratePct || ""} onChange={(e) => set(i, { ratePct: Number(e.target.value) || 0 })} /></label>
            <Money label="Monthly EMI" value={d.emi} onChange={(emi) => set(i, { emi })} />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid size-11 place-items-center rounded-[12px] text-red hover:bg-red-bg" aria-label={`Remove ${d.name || "debt"}`}><Icon name="trash" size={17} /></button>
          </div>
        ))}
        {value.length === 0 && <p className={cx(box, "text-center text-sm text-secondary")}>No debts — great. Add one if you have a loan or card balance.</p>}
        <button type="button" onClick={() => onChange([...value, { name: "", balance: 0, ratePct: 0, emi: 0 }])} className="flex items-center gap-2 text-sm font-medium text-blue"><Icon name="plus" size={16} />Add a debt</button>
      </div>
    </>
  );
}

export function GoalsStep({ value, onChange }: Props<"goals">) {
  const set = (i: number, patch: Partial<Answers["goals"][number]>) => onChange(value.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  return (
    <>
      <Title caption="Step 7 of 7 · Goals" title="What are you saving for?" text="Marriage, higher studies, Hajj, a home, a new laptop… Goals come after your emergency fund and costly debts in your plan." />
      <div className="mt-6 space-y-3">
        {value.map((g, i) => (
          <div key={i} className={cx(box, "grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end")}>
            <label className="block"><span className="text-[13px] font-medium">Goal</span><input className={cx(numInput, "mt-1.5")} value={g.name} maxLength={40} onChange={(e) => set(i, { name: e.target.value })} placeholder="e.g. Higher studies" /></label>
            <Money label="Amount needed" value={g.amount} onChange={(amount) => set(i, { amount })} />
            <label className="block"><span className="text-[13px] font-medium">By</span><input type="month" className={cx(numInput, "mt-1.5")} value={g.by} onChange={(e) => set(i, { by: e.target.value })} /></label>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid size-11 place-items-center rounded-[12px] text-red hover:bg-red-bg" aria-label={`Remove ${g.name || "goal"}`}><Icon name="trash" size={17} /></button>
          </div>
        ))}
        {value.length === 0 && <p className={cx(box, "text-center text-sm text-secondary")}>No goals yet.</p>}
        <button type="button" onClick={() => onChange([...value, { name: "", amount: 0, by: "" }])} className="flex items-center gap-2 text-sm font-medium text-blue"><Icon name="plus" size={16} />Add a goal</button>
      </div>
    </>
  );
}
