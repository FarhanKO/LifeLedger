"use client";
// "Review duplicates" popup: pairs of entries that look like the same payment recorded twice, each with how sure
// the rules are and why. For each pair: merge into one, delete one, or keep both (never asked again).
import { useState } from "react";
import { api } from "@/components/api";
import { Modal } from "@/components/ui/Modal";
import { Button, Chip, type Tone } from "@/components/ui/primitives";
import type { DuplicatePair, Transaction } from "./types";

const ORIGIN: Record<string, string> = { MANUAL: "added by you", BILL: "bill payment", RECURRING: "recurring", IMPORT: "imported" };

/** 90 %+ is almost certainly the same payment; below 75 % it is worth a closer look. */
const sureTone = (pct: number): Tone => (pct >= 90 ? "red" : pct >= 75 ? "amber" : "blue");

function EntryRow({ t, onDelete, busy }: { t: Transaction; onDelete: () => void; busy: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] bg-white px-3 py-2.5 text-sm">
      <span className="w-12 shrink-0 text-xs text-secondary">{t.dateLabel}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{t.description}</span>
        <span className="block truncate text-xs text-secondary">
          {t.category.name} · {t.walletLabel} · {ORIGIN[t.source] ?? t.source}{t.onStatement && " · on statement"}
        </span>
      </span>
      <span className="num shrink-0 font-semibold">{t.amountText}</span>
      <Button size="sm" variant="ghost" icon="trash" disabled={busy} onClick={onDelete} aria-label={`Delete ${t.description} on ${t.dateLabel}`}>
        <span className="hidden sm:inline">Delete</span>
      </Button>
    </div>
  );
}

export function DuplicatesModal({ pairs, intro, onClose, onChanged }: {
  pairs: DuplicatePair[];
  intro?: string; // e.g. what the statement import just did
  onClose: () => void;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(pairs);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[]>([]); // what was done, shown once every pair is answered

  async function answer(p: DuplicatePair, action: "keep" | "delete" | "merge", deleteId?: string) {
    setBusy(p.key);
    setError("");
    try {
      await api("/api/transactions/duplicates", { body: { aId: p.a.id, bId: p.b.id, action, deleteId } });
      setOpen((list) => list.filter((x) => x.key !== p.key));
      setDone((d) => [...d, action === "keep" ? "kept both" : action === "merge" ? "merged" : "deleted one"]);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <Modal title="Review duplicates" onClose={onClose} wide>
      <div className="space-y-4">
        {intro && <p className="rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{intro}</p>}
        {open.length > 0 ? (
          <p className="text-sm text-secondary">
            I think these are duplicate entries: the same payment recorded twice. Merge them into one, delete one, or keep both if they really were two payments.
          </p>
        ) : (
          <p className="rounded-inner bg-card px-4 py-6 text-center text-sm text-secondary">
            All sorted{done.length > 0 && ` — ${done.join(", ")}`}. No duplicates left.
          </p>
        )}
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

        {open.map((p) => (
          <div key={p.key} className="rounded-inner bg-card p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Chip tone={sureTone(p.confidence)} dot>{p.confidence}% sure</Chip>
              <span className="text-xs text-secondary">{p.reason}</span>
            </div>
            <div className="space-y-2">
              <EntryRow t={p.a} busy={busy === p.key} onDelete={() => answer(p, "delete", p.a.id)} />
              <EntryRow t={p.b} busy={busy === p.key} onDelete={() => answer(p, "delete", p.b.id)} />
            </div>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button size="sm" disabled={busy === p.key} onClick={() => answer(p, "keep")}>Keep both</Button>
              <Button
                size="sm"
                variant="primary"
                disabled={busy === p.key || !p.canMerge}
                title={p.canMerge ? "Keep one entry and fold in what only the other had" : "Both are bill, debt or goal payments — delete one instead"}
                onClick={() => answer(p, "merge")}
              >
                Merge into one
              </Button>
            </div>
          </div>
        ))}

        <div className="flex justify-end">
          <Button variant={open.length ? "secondary" : "primary"} onClick={onClose}>{open.length ? "Decide later" : "Done"}</Button>
        </div>
      </div>
    </Modal>
  );
}
