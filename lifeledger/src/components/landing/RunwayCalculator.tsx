"use client";
// "How long would your savings last?" — a no-sign-up taste of the Emergency Fund feature.
// It uses the SAME rules as the app (modules/emergency/rules.ts): target months = 3 + 1 per person who relies
// on you (up to 3) + 3 for irregular income. Everything runs in the browser; nothing typed here is saved or sent.
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";
import { formatBDT, toPaisa } from "@/server/core/money";
import { monthlyToClose, runwayMonths, targetMonths } from "@/server/modules/emergency/rules";
import { AUTH, CtaLink, h2 } from "./Explained";

const SCALE = 12; // the month bar shows one year

export function RunwayCalculator() {
  const [savings, setSavings] = useState(100000); // taka
  const [costs, setCosts] = useState(25000); // taka per month
  const [people, setPeople] = useState(2);
  const [irregular, setIrregular] = useState(true);

  const months = targetMonths(people, irregular);
  const saved = toPaisa(savings);
  const target = toPaisa(costs) * BigInt(months.total);
  const gap = target > saved ? target - saved : 0n;
  const runway = runwayMonths(saved, toPaisa(costs)) ?? 0; // costs are never 0 (slider minimum is ৳5,000)
  const perMonth = monthlyToClose(gap, 12); // what to save each month to close the gap in a year

  return (
    <section id="calculator" aria-labelledby="calc-title" className="mx-auto max-w-[1200px] -scroll-mt-12 px-5 py-20 sm:px-8 lg:-scroll-mt-20 lg:py-28">
      <div className="hero rounded-[40px] p-5 sm:p-10 lg:p-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <div>
            <h2 id="calc-title" className={h2}>How long would your savings last?</h2>
            <p className="mt-5 max-w-[30rem] text-[17px] leading-7 text-nav">
              Try the emergency-fund maths LifeLedger uses. No account needed, and nothing you enter here is saved or sent anywhere.
            </p>

            <div className="mt-9 space-y-7">
              <Slider
                id="calc-savings" label="Money you could use today" value={savings} onChange={setSavings} min={0} max={1000000} step={5000}
                help="Cash, bKash, Nagad and bank money you could reach within a day."
              />
              <Slider
                id="calc-costs" label="Must-pay costs each month" value={costs} onChange={setCosts} min={5000} max={200000} step={1000}
                help="Rent, food, bills, EMIs and money you send family. Leave out treats you could pause."
              />

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-[18rem]">
                  <p id="calc-people-label" className="text-[15px] font-semibold">People who rely on your income</p>
                  <p className="mt-1 text-[13px] leading-5 text-nav">Each one adds a month to your target, up to three.</p>
                </div>
                <div role="group" aria-labelledby="calc-people-label" className="flex items-center gap-1 rounded-[16px] bg-white p-1">
                  <StepButton icon="minus" label="One person fewer" disabled={people === 0} onClick={() => setPeople(people - 1)} />
                  <output aria-live="polite" className="num w-10 text-center text-lg font-bold">{people === 3 ? "3+" : people}</output>
                  <StepButton icon="plus" label="One person more" disabled={people === 3} onClick={() => setPeople(people + 1)} />
                </div>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-[18rem]">
                  <p id="calc-irregular-label" className="text-[15px] font-semibold">My income changes month to month</p>
                  <p className="mt-1 text-[13px] leading-5 text-nav">Freelance, business or commission work. Adds 3 months, because a slow month can come without warning.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={irregular}
                  aria-labelledby="calc-irregular-label"
                  onClick={() => setIrregular(!irregular)}
                  className={cx("relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue", irregular ? "bg-ink" : "bg-white")}
                >
                  <span className={cx("absolute top-1 size-6 rounded-full shadow-sm transition-[left,background-color] duration-200", irregular ? "left-7 bg-white" : "left-1 bg-muted")} />
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] bg-white p-5 sm:p-8" aria-live="polite">
            <p className="text-sm text-secondary">If your income stopped today</p>
            <p className="num mt-1 text-[clamp(2.5rem,5vw,3.5rem)] font-bold leading-none tracking-[-0.03em]">
              {runway >= 100 ? "100+" : runway} {runway === 1 ? "month" : "months"}
            </p>
            <p className="mt-3 text-[15px] leading-6 text-nav">
              {formatBDT(saved)} would cover {formatBDT(toPaisa(costs))} of must-pay costs a month for about {runway >= 100 ? "100+" : runway} {runway === 1 ? "month" : "months"}.
            </p>

            <MonthBar runway={runway} target={months.total} />

            <div className="mt-7 rounded-[20px] bg-card p-4 sm:p-5">
              <p className="text-sm text-secondary">Your safety target</p>
              <p className="num mt-0.5 text-xl font-bold">{months.total} months · {formatBDT(target)}</p>
              <ul className="mt-3 flex flex-wrap gap-1.5 text-xs font-medium">
                <li className="rounded-full bg-white px-2.5 py-1">{months.base} months for everyone</li>
                {months.forDependents > 0 && <li className="rounded-full bg-white px-2.5 py-1">+{months.forDependents} for people who rely on you</li>}
                {months.forIrregular > 0 && <li className="rounded-full bg-white px-2.5 py-1">+{months.forIrregular} for changing income</li>}
              </ul>
              <p className="mt-4 flex gap-2 text-sm leading-6">
                <Icon name={gap === 0n ? "circle-check" : "target"} size={18} className={cx("mt-0.5 shrink-0", gap === 0n ? "text-green" : "text-violet")} />
                {gap === 0n
                  ? "You have reached your target. Keep this money somewhere you can reach within a day."
                  : `You are ${formatBDT(gap)} short. Saving ${formatBDT(perMonth)} a month gets you there in a year.`}
              </p>
            </div>

            <CtaLink id="calc-signup" href={AUTH.signup} className="mt-7" hint="These numbers are not kept. Your account builds this plan from your real balances and updates it as you spend.">
              Get my full plan
            </CtaLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function Slider({ id, label, help, value, onChange, min, max, step }: {
  id: string; label: string; help: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-[15px] font-semibold">{label}</label>
        <output htmlFor={id} className="num text-lg font-bold">{formatBDT(toPaisa(value))}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-describedby={`${id}-help`}
        aria-valuetext={formatBDT(toPaisa(value))}
        className="mt-3 h-2 w-full cursor-pointer accent-ink"
      />
      <p id={`${id}-help`} className="mt-1.5 text-[13px] leading-5 text-nav">{help}</p>
    </div>
  );
}

function StepButton({ icon, label, disabled, onClick }: { icon: string; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="grid size-10 place-items-center rounded-[12px] text-primary hover:bg-card disabled:opacity-30">
      <Icon name={icon} size={18} />
    </button>
  );
}

/** Twelve month cells: dark = covered by savings now, dashed = months still to save for the target. */
function MonthBar({ runway, target }: { runway: number; target: number }) {
  return (
    <div className="mt-7">
      <div className="flex gap-1">
        {Array.from({ length: SCALE }, (_, i) => {
          const fill = Math.max(0, Math.min(1, runway - i)); // how much of month i+1 the savings cover
          const inTarget = i < target;
          return (
            <span key={i} className={cx("relative h-9 flex-1 overflow-hidden rounded-[8px]", inTarget ? "border border-dashed border-[#b9c3d9] bg-card" : "bg-card/60")}>
              <span className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-300" style={{ width: `${fill * 100}%` }} />
            </span>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted"><span>Month 1</span><span>6</span><span>12</span></div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-nav">
        <li className="flex items-center gap-1.5"><span className="size-3 rounded-[4px] bg-ink" />Covered by savings</li>
        <li className="flex items-center gap-1.5"><span className="size-3 rounded-[4px] border border-dashed border-[#b9c3d9] bg-card" />Still to save for your target</li>
      </ul>
    </div>
  );
}
