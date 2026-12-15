"use client";
// Recurring entries (monthly salary, rent, auto-transfers): the cron job posts them on their day.
// Pause/resume = PATCH /api/recurring/:id, remove = DELETE /api/recurring/:id.
// Closed it lists names and amounts; a click or pointing at it adds how they work and each next date.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { ExpandCard, ExpandChevron, WhenOpen } from "@/components/ui/ExpandCard";
import { IconTile, cx } from "@/components/ui/primitives";
import type { Recurring } from "./types";

export function RecurringCard({ rules, onChanged }: { rules: Recurring[]; onChanged: () => void }) {
  const [error, setError] = useState("");

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      setError("");
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <ExpandCard hover>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Recurring entries</h2>
        <ExpandChevron label="dates" />
      </div>
      <WhenOpen><p className="pt-1 text-xs text-secondary">Added automatically on their date · tick “Repeat every month” when you save an entry.</p></WhenOpen>
      <div className="mt-3 space-y-2">
        {rules.map((r) => (
          <div key={r.id} className={cx("flex items-center gap-3 rounded-[14px] bg-white p-2.5", !r.active && "opacity-60")}>
            <IconTile name={r.category.icon} className="size-9 bg-card" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.description}</p>
              {!r.active && <p className="text-[11px] text-secondary">Paused</p>}
              {r.active && <WhenOpen><p className="truncate text-[11px] text-secondary">{r.schedule} · next {r.nextRun} · {r.wallet}</p></WhenOpen>}
            </div>
            <span className={cx("num text-sm font-semibold", r.type === "INCOME" && "text-green")}>{r.amountText}</span>
            <button onClick={() => run(() => api(`/api/recurring/${r.id}`, { method: "PATCH", body: { active: !r.active } }))} className="grid size-8 place-items-center rounded-full hover:bg-card" title={r.active ? "Pause" : "Resume"} aria-label={r.active ? `Pause ${r.description}` : `Resume ${r.description}`}>
              <Icon name={r.active ? "clock" : "refresh"} size={15} />
            </button>
            <button onClick={() => confirm(`Stop "${r.description}" for good? Past entries stay.`) && run(() => api(`/api/recurring/${r.id}`, { method: "DELETE" }))} className="grid size-8 place-items-center rounded-full text-red hover:bg-red-bg" title="Remove" aria-label={`Remove ${r.description}`}>
              <Icon name="trash" size={15} />
            </button>
          </div>
        ))}
        {rules.length === 0 && <p className="rounded-[14px] bg-white p-3 text-center text-xs text-secondary">No recurring entries yet.</p>}
      </div>
      {error && <p className="mt-2 rounded-[12px] bg-red-bg px-3 py-2 text-xs text-red">{error}</p>}
    </ExpandCard>
  );
}
