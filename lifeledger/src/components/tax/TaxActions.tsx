"use client";
// Tax Rebate & Investment Planner + Grow Your Money (Member 3 · Taufiqur): edit income details, mark investments,
// take the risk quiz and run the idle-vs-invested calculator. The tax maths runs on the server (tax/rules.ts).
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as taxService from "@/server/modules/tax/service";
import { Picker, walletOptions } from "@/components/ui/Picker";

type Planner = Awaited<ReturnType<typeof taxService.planner>>;
type Grow = Awaited<ReturnType<typeof taxService.grow>>;
type Wallet = { id: string; name: string; balanceText: string };

/** Income and taxpayer details for the year (salary, bonus, freelance, business, other income, tax already paid, category, location). */
export function ProfileButton({ p }: { p: Planner }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    grossSalary: String(p.profile.grossSalary), festivalBonus: String(p.profile.festivalBonus), businessIncome: String(p.profile.businessIncome),
    freelanceIncome: String(p.profile.freelanceIncome), otherIncome: String(p.profile.otherIncome), taxPaid: String(p.profile.taxPaid),
    category: p.profile.category, location: p.profile.location,
  });
  const [freelanceClaim, setFreelanceClaim] = useState(p.profile.freelanceClaim);
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <Button variant="soft" icon="pencil" onClick={() => setOpen(true)}>My income details</Button>
      {open && (
        <Modal title={`Income for FY ${p.fiscalYear}`} onClose={() => setOpen(false)}>
          <form onSubmit={(e) => { e.preventDefault(); run(() => api("/api/tax", { method: "PUT", body: { ...form, freelanceClaim } }), () => setOpen(false)); }} className="space-y-3">
            {p.estimated && <Notice tone="blue">These are projected from your Transactions. Correct them to make the estimate exact.</Notice>}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Yearly salary (৳)"><input className={inputClass} inputMode="decimal" value={form.grossSalary} onChange={set("grossSalary")} /></Field>
              <Field label="Festival bonus (৳)"><input className={inputClass} inputMode="decimal" value={form.festivalBonus} onChange={set("festivalBonus")} /></Field>
              <Field label="Freelance income (৳)"><input className={inputClass} inputMode="decimal" value={form.freelanceIncome} onChange={set("freelanceIncome")} /></Field>
              <Field label="Business income (৳)"><input className={inputClass} inputMode="decimal" value={form.businessIncome} onChange={set("businessIncome")} /></Field>
              <Field label="Interest, rent & other (৳)" hint="Bank and DPS profit, rent received, tuition…"><input className={inputClass} inputMode="decimal" value={form.otherIncome} onChange={set("otherIncome")} /></Field>
              <Field label="Tax already paid (৳)" hint="Cut from salary or bank profit, or paid in advance."><input className={inputClass} inputMode="decimal" value={form.taxPaid} onChange={set("taxPaid")} /></Field>
            </div>
            {p.freelanceExemptAvailable && (
              <label className="flex items-start gap-2.5 rounded-inner bg-card p-3 text-[13px]">
                <input type="checkbox" className="mt-0.5 size-4 accent-ink" checked={freelanceClaim} onChange={(e) => setFreelanceClaim(e.target.checked)} />
                <span><b className="block font-semibold">My freelance income is tax-free this year</b><span className="text-secondary">Only if it is from IT-enabled services (software, design, writing online…) and came in through a bank. Remittance and family support are never counted.</span></span>
              </label>
            )}
            <Field label="Taxpayer category">
              <Picker variant="field" label="Taxpayer category" value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={p.categories.map((c) => ({ value: c.key, label: c.label }))} />
            </Field>
            <Field label="Where you live" hint="Sets the minimum tax.">
              <Picker variant="field" label="Where you live" value={form.location} onChange={(v) => setForm({ ...form, location: v })} options={p.locations.map((c) => ({ value: c.key, label: c.label }))} />
            </Field>
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save and recalculate</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Mark an investment as made (DPS, Sanchayapatra…); optionally count it towards a savings goal. */
export function InvestmentButton({ p, goals, wallets, preset }: { p: Planner; goals: { id: string; name: string }[]; wallets: Wallet[]; preset?: { optionKey: string; amount: number } }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ optionKey: preset?.optionKey ?? p.options[0]?.key ?? "", amount: preset ? String(preset.amount) : "", goalId: "", walletId: wallets[0]?.id ?? "", note: "" });
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { optionKey: form.optionKey, amount: form.amount, goalId: form.goalId || undefined, walletId: form.goalId ? form.walletId : undefined, note: form.note || undefined };
    run(() => api("/api/tax/investments", { body }), () => setOpen(false));
  }
  return (
    <>
      {preset ? <Button size="sm" variant="soft" icon="check" onClick={() => setOpen(true)}>I invested</Button> : <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>Mark an investment</Button>}
      {open && (
        <Modal title="Mark an investment as made" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Investment">
              <Picker variant="field" label="Investment" value={form.optionKey} onChange={(v) => setForm({ ...form, optionKey: v })} options={p.options.map((o) => ({ value: o.key, label: `${o.name}${o.rebateEligible ? " · rebate-eligible" : ""}` }))} />
            </Field>
            <Field label="Amount (৳)"><input className={inputClass} inputMode="decimal" value={form.amount} onChange={set("amount")} required autoFocus /></Field>
            <Field label="Count it towards a goal? (optional)" hint="The money then leaves a wallet as a goal contribution.">
              <Picker variant="field" label="Count it towards a goal? (optional)" value={form.goalId} onChange={(v) => setForm({ ...form, goalId: v })} options={[{ value: "", label: "No" }, ...goals.map((g) => ({ value: g.id, label: g.name }))]} />
            </Field>
            {form.goalId && (
              <Field label="From wallet">
                <Picker variant="field" label="From wallet" value={form.walletId} onChange={(v) => setForm({ ...form, walletId: v })} options={walletOptions(wallets)} />
              </Field>
            )}
            <Field label="Note"><input className={inputClass} value={form.note} onChange={set("note")} placeholder="Monthly DPS" /></Field>
            <Notice>{error}</Notice>
            <Button variant="primary" className="w-full" icon="check" disabled={busy}>Save</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function DeleteInvestment({ id }: { id: string }) {
  const { run } = useAction();
  return (
    <button className="grid size-8 place-items-center rounded-full text-muted hover:bg-red-bg hover:text-red" aria-label="Delete investment" onClick={() => confirm("Remove this investment from the planner?") && run(() => api(`/api/tax/investments/${id}`, { method: "DELETE" }))}>
      <Icon name="trash" size={14} />
    </button>
  );
}

/** The five-question risk quiz → Conservative, Balanced or Growth. */
export function RiskQuizButton({ quiz, current }: { quiz: { q: string; a: string[] }[]; current: string | null }) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<number[]>(Array(quiz.length).fill(0));
  const [result, setResult] = useState<string | null>(null);
  const { run, busy, error } = useAction();
  return (
    <>
      <Button size="sm" variant={current ? "secondary" : "primary"} icon="list-checks" onClick={() => { setResult(null); setOpen(true); }}>{current ? "Retake the risk quiz" : "Take the 1-minute risk quiz"}</Button>
      {open && (
        <Modal title="How much risk suits you?" onClose={() => setOpen(false)} wide>
          {result ? (
            <>
              <Notice tone="green">{result}</Notice>
              <Button variant="primary" className="mt-4 w-full" onClick={() => setOpen(false)}>Done</Button>
            </>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); run(() => api<{ text: string }>("/api/tax/risk-quiz", { body: { answers } }), (r) => setResult(r.text)); }} className="space-y-4">
              {quiz.map((item, i) => (
                <fieldset key={item.q}>
                  <legend className="text-sm font-semibold">{i + 1}. {item.q}</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {item.a.map((label, j) => (
                      <button type="button" key={label} onClick={() => setAnswers(answers.map((v, k) => (k === i ? j + 1 : v)))} className={cx("rounded-[12px] border px-3 py-2 text-left text-[13px]", answers[i] === j + 1 ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-card")}>{label}</button>
                    ))}
                  </div>
                </fieldset>
              ))}
              <Notice>{error}</Notice>
              <Button variant="primary" className="w-full" icon="check" disabled={busy || answers.includes(0)}>See my profile</Button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}

/** Grow Your Money: what a monthly amount becomes, idle vs invested, before and after inflation. */
export function GrowCalculator({ initial }: { initial: Grow }) {
  const [data, setData] = useState(initial);
  const [monthly, setMonthly] = useState(String(initial.calculator.monthly));
  const [years, setYears] = useState(String(initial.calculator.years));
  const [error, setError] = useState("");
  useEffect(() => {
    const m = Number(monthly);
    const y = Number(years);
    if (!(m > 0) || !(y >= 1)) return;
    const timer = setTimeout(() => api<Grow>(`/api/tax/grow?monthly=${m}&years=${y}`).then(setData).catch((e) => setError(e.message)), 300);
    return () => clearTimeout(timer);
  }, [monthly, years]);

  const best = Math.max(...data.calculator.rows.map((r) => r.real));
  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Every month (৳)"><input className={cx(inputClass, "!w-36 shrink-0")} inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></Field>
        <Field label="For (years)"><input className={cx(inputClass, "!w-24 shrink-0")} type="number" min={1} max={30} value={years} onChange={(e) => setYears(e.target.value)} /></Field>
        <Chip tone="violet" dot className="mb-2.5">{data.profile.toLowerCase()} profile · {data.inflationPct}% inflation</Chip>
      </div>
      <Notice>{error}</Notice>
      <div className="overflow-x-auto rounded-inner bg-white">
        <table className="w-full min-w-[520px] text-left text-[13px]">
          <thead className="text-xs text-secondary"><tr><th className="px-4 py-3">Where it sits</th><th className="px-4 py-3">Return</th><th className="px-4 py-3 text-right">You end with</th><th className="px-4 py-3 text-right">In today&apos;s money</th></tr></thead>
          <tbody>
            {data.calculator.rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3 text-secondary">{r.returnText}</td>
                <td className="num px-4 py-3 text-right">{r.nominalText}</td>
                <td className={cx("num px-4 py-3 text-right font-semibold", r.key === "IDLE" ? "text-red" : r.real === best && "text-green")}>{r.realText}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-line px-4 py-2.5 text-xs text-secondary">You pay in {data.calculator.rows[0]?.paidInText}. &quot;Today&apos;s money&quot; removes {data.inflationPct}% inflation a year.</p>
      </div>
      <p className="flex items-start gap-2 rounded-[14px] bg-amber-bg p-3 text-[13px] text-amber"><Icon name="alert" size={15} className="mt-0.5 shrink-0" />{data.idleWarning}</p>
      {data.goals.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {data.goals.map((g) => (
            <div key={g.id} className="rounded-inner bg-white p-4 text-[13px]">
              <p className="font-semibold">{g.name} · {g.years} years</p>
              <p className="mt-1 text-secondary">{g.monthlyText} a month · fits: {g.options.join(", ") || "keep it in savings"}</p>
              {g.best && <p className="mt-2">In {g.best.name}: <b>{g.best.realText}</b> in today&apos;s money vs <span className="text-red">{g.idleRealText}</span> idle.</p>}
              <p className="mt-2 text-xs text-nav">{g.note}</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-secondary">{data.disclaimer}</p>
    </div>
  );
}
