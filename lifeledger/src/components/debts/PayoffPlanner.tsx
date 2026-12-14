"use client";
// Debt payoff planner: compares Avalanche, Snowball and the user's Custom order with an optional extra amount a month
// (GET /api/debts/strategies?extra=). The Custom order is saved with PUT /api/debts/order.
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { MoneyLineChart } from "@/components/charts/Charts";
import { Icon } from "@/components/ui/Icon";
import { inputClass } from "@/components/ui/Modal";
import { Chip, Notice, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { formatTaka } from "@/server/core/money";
import type * as debtService from "@/server/modules/debt/service";

type Plan = Awaited<ReturnType<typeof debtService.strategies>>;
const QUICK = [0, 1000, 2000, 5000];
const LINE: Record<string, string> = { AVALANCHE: "ink", SNOWBALL: "amber", CUSTOM: "blue" };

export function PayoffPlanner({ initial, debts }: { initial: Plan; debts: { id: string; name: string }[] }) {
  const [plan, setPlan] = useState(initial);
  const [extra, setExtra] = useState(String(initial.extra));
  const [order, setOrder] = useState(debts);
  const [error, setError] = useState("");
  const saving = useAction();

  // Re-run the comparison shortly after the extra amount changes.
  useEffect(() => {
    const amount = Number(extra) || 0;
    const timer = setTimeout(() => {
      api<Plan>(`/api/debts/strategies?extra=${amount}`).then(setPlan).catch((e) => setError(e.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [extra]);

  /** Move a debt up or down in the Custom order and save it. */
  function move(index: number, by: -1 | 1) {
    const next = [...order];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setOrder(next);
    saving.run(() => api("/api/debts/order", { method: "PUT", body: { ids: next.map((d) => d.id) } }), () =>
      api<Plan>(`/api/debts/strategies?extra=${Number(extra) || 0}`).then(setPlan),
    );
  }

  if (!plan.strategies.length) return null;
  const longest = Math.max(...plan.strategies.map((s) => s.path.length));
  const data = Array.from({ length: longest }, (_, m) => ({
    x: m === 0 ? "Now" : `${m}m`,
    ...Object.fromEntries(plan.strategies.map((s) => [s.key, s.path[m] ?? null])),
  }));

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-nav">Extra each month</span>
        <input className={cx(inputClass, "!h-9 !w-28 shrink-0")} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Extra each month (৳)" />
        {QUICK.map((q) => (
          <button key={q} onClick={() => setExtra(String(q))} className={cx("h-8 rounded-full px-3 text-xs font-semibold", Number(extra) === q ? "bg-ink text-white" : "bg-white text-nav")}>
            {q === 0 ? "None" : formatTaka(q, { sign: true })}
          </button>
        ))}
      </div>
      <Notice>{error || saving.error}</Notice>
      {plan.effect && <p className="rounded-[14px] bg-ink px-4 py-3 text-sm text-white"><Icon name="zap" size={15} className="mr-1.5 inline" />{plan.effect.text}</p>}

      <div className="grid gap-3 md:grid-cols-3">
        {plan.strategies.map((s) => (
          <div key={s.key} className={cx("rounded-inner bg-white p-4", s.key === plan.recommended && "ring-2 ring-ink")}>
            <div className="flex items-center justify-between gap-2">
              <b>{s.name}</b>
              {s.key === plan.recommended && <Chip tone="ink">Saves most</Chip>}
            </div>
            <p className="mt-1 text-xs text-secondary">{s.detail}</p>
            <p className="num mt-3 text-xl font-bold">{s.debtFreeLabel}</p>
            <p className="text-xs text-secondary">{s.months} months · {s.interestText} interest</p>
            <ol className="mt-3 space-y-1 text-xs">
              {s.order.map((o, i) => (
                <li key={o.id} className="flex justify-between gap-2"><span>{i + 1}. {o.name}</span><span className="text-secondary">{o.paidOffLabel ?? "—"}</span></li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="rounded-inner bg-white p-4">
          <p className="caption">Total owed, month by month</p>
          <MoneyLineChart data={data} series={plan.strategies.map((s) => ({ key: s.key, label: s.name, color: LINE[s.key], dashed: s.key === "SNOWBALL" }))} height={200} />
          <div className="mt-2 flex gap-4 text-xs text-nav">
            {plan.strategies.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className={cx("h-0.5 w-4 rounded", s.key === "AVALANCHE" ? "bg-ink" : s.key === "SNOWBALL" ? "bg-amber" : "bg-blue")} />{s.name}</span>)}
          </div>
        </div>
        <div className="rounded-inner bg-white p-4">
          <p className="caption">Your custom order</p>
          <ol className="mt-3 space-y-2">
            {order.map((d, i) => (
              <li key={d.id} className="flex items-center gap-2 text-sm">
                <span className="grid size-6 place-items-center rounded-full bg-card text-xs font-semibold">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <button disabled={i === 0 || saving.busy} onClick={() => move(i, -1)} className="grid size-7 place-items-center rounded-full hover:bg-card disabled:opacity-30" aria-label={`Move ${d.name} up`}><Icon name="chevron-left" size={14} className="rotate-90" /></button>
                <button disabled={i === order.length - 1 || saving.busy} onClick={() => move(i, 1)} className="grid size-7 place-items-center rounded-full hover:bg-card disabled:opacity-30" aria-label={`Move ${d.name} down`}><Icon name="chevron-down" size={14} /></button>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-secondary">The extra amount goes to the first debt in the order; when it is paid off, its installment rolls on to the next.</p>
        </div>
      </div>
    </div>
  );
}
