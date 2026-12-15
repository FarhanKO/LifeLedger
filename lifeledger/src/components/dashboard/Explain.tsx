"use client";
// "Explain this" for any dashboard item (Safe to Spend, Things to Know, Suggestions). Calls POST /api/insights/explain
// and shows the explanation with its month-by-month history. Text is from Claude in live mode, else from the rules;
// either way every number comes from LifeLedger's rules, and the box says which one wrote it.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Button, Chip, cx } from "@/components/ui/primitives";

type Explained = {
  title: string; summary: string; points: string[]; nextStep: string;
  source: "claude" | "rules"; sourceLabel: string; note: string | null;
  history: { name: string; months: { month: string; amount: string; current: boolean }[] }[];
};

/** "৳1,09,900" → 109900 (only to size the bars; the label shows the text as given). */
const amountOf = (text: string) => Number(text.replace(/[^\d.]/g, "")) || 0;

function HistoryBars({ name, months }: Explained["history"][number]) {
  const max = Math.max(1, ...months.map((m) => amountOf(m.amount)));
  return (
    <div className="rounded-inner bg-card p-3.5">
      <p className="text-xs font-semibold text-secondary">{name} · last {months.length} months</p>
      <div className="mt-2 flex h-24 items-end gap-1.5">
        {months.map((m) => (
          <div key={m.month} className="flex flex-1 flex-col items-center gap-1" title={`${m.month}: ${m.amount}${m.current ? " (so far)" : ""}`}>
            <div className={cx("w-full rounded-t-[6px]", m.current ? "bg-blue" : "bg-muted/60")} style={{ height: `${Math.max(3, (amountOf(m.amount) / max) * 80)}px` }} />
            <span className={cx("text-[10px]", m.current ? "font-semibold text-blue" : "text-secondary")}>{m.month}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExplainButton({ subject, itemKey, onOpen, className }: { subject: "safe" | "thing" | "suggestion" | "forecast"; itemKey: string; onOpen?: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Explained | null>(null);
  const [error, setError] = useState("");

  async function show() {
    setOpen(true);
    setError("");
    onOpen?.();
    try {
      setData(await api<Explained>("/api/insights/explain", { body: { subject, key: itemKey } }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <button onClick={show} className={cx("inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-violet hover:underline", className)}>
        <Icon name="ai" size={14} />Explain this
      </button>
      {open && (
        <Modal title="Explain this" onClose={() => { setOpen(false); setData(null); }} wide>
          <div className="flex flex-wrap gap-2">
            <Chip tone="violet" dot>Educational</Chip>
            {data && <Chip tone={data.source === "claude" ? "blue" : "neutral"} dot>{data.source === "claude" ? "Written by Claude" : "Offline · rule-based"}</Chip>}
          </div>
          {!data && !error && <p className="mt-4 text-sm text-secondary">Looking at your last six months…</p>}
          {error && <p className="mt-4 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          {data && (
            <>
              <p className="mt-3 text-lg font-semibold">{data.title}</p>
              <p className="mt-2 text-[15px] leading-7">{data.summary}</p>
              <ul className="mt-3 space-y-2">
                {data.points.map((p) => (
                  <li key={p} className="flex gap-2 text-sm leading-6 text-nav"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-violet" />{p}</li>
                ))}
              </ul>
              {data.history.length > 0 && (
                <div className={cx("mt-4 grid gap-3", data.history.length > 1 && "sm:grid-cols-2")}>
                  {data.history.map((h) => <HistoryBars key={h.name} {...h} />)}
                </div>
              )}
              <p className="mt-4 rounded-inner bg-active px-4 py-3 text-sm font-medium">Next step: {data.nextStep}</p>
              {data.note && <p className="mt-3 text-xs text-amber">{data.note}</p>}
              <p className="mt-4 text-xs text-secondary">{data.sourceLabel}. Every number comes from LifeLedger&apos;s rules using your data; the AI only words it. For personal advice, talk to a Verified Counsellor.</p>
              <Button variant="soft" icon="users" href="/counsellors" className="mt-4 w-full">Talk to a counsellor</Button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
