"use client";
// Quick entry cards in the assistant chat (like Khata Pilot): what the user typed or said, read as entries to confirm.
// Each card says what will happen; the user may change the wallet or category, then taps the button to save it,
// or Cancel. Nothing is saved before that tap. Cards from the AI are marked, because the AI only proposes.
import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/api";
import { AiMark } from "@/components/ui/AiMark";
import { Icon } from "@/components/ui/Icon";
import { Picker, walletOptions } from "@/components/ui/Picker";
import { Button, Chip, cx } from "@/components/ui/primitives";
import type * as commands from "@/server/ai/commands";

export type EntryResult = NonNullable<Awaited<ReturnType<typeof commands.propose>>>;
type Proposal = EntryResult["proposals"][number];
type State = { status: "ready" | "busy" | "cancelled" } | { status: "done"; text: string; href: string } | { status: "error"; text: string };

export function EntryCards({ result, onTry }: { result: EntryResult; onTry: (text: string) => void }) {
  const [actions, setActions] = useState(result.proposals.map((p) => p.action)); // the user's edits (wallet, category)
  const [states, setStates] = useState<State[]>(result.proposals.map(() => ({ status: "ready" })));
  const setState = (i: number, s: State) => setStates((all) => all.map((x, j) => (j === i ? s : x)));

  async function save(i: number) {
    setState(i, { status: "busy" });
    try {
      const r = await api<{ text: string; href: string }>("/api/assistant/command/run", { body: { action: actions[i] } });
      setState(i, { status: "done", ...r });
    } catch (e) {
      setState(i, { status: "error", text: (e as Error).message });
    }
  }
  const ready = states.map((s, i) => (s.status === "ready" ? i : -1)).filter((i) => i >= 0);
  const examples = "examples" in result ? result.examples : undefined;

  return (
    <div className="min-w-0 flex-1 space-y-2">
      {result.proposals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pl-1">
          {result.source === "ai" ? (
            <Chip tone="violet"><AiMark size={12} />Proposed by AI · check it, saved only when you tap</Chip>
          ) : (
            <Chip tone="neutral" dot>Read on this device · saved only when you tap</Chip>
          )}
        </div>
      )}

      {result.proposals.map((p, i) => (
        <Card key={i} proposal={p} action={actions[i]} state={states[i]} wallets={result.wallets} categories={result.categories}
          onChange={(a) => setActions((all) => all.map((x, j) => (j === i ? a : x)))} onSave={() => save(i)} onCancel={() => setState(i, { status: "cancelled" })} />
      ))}

      {ready.length > 1 && (
        <Button variant="primary" size="sm" icon="check" onClick={() => ready.forEach((i) => save(i))}>Add all {ready.length}</Button>
      )}

      {result.problems.map((p) => (
        <div key={p.title} className="flex gap-2 rounded-[16px] bg-amber-bg px-4 py-3 text-sm text-amber">
          <Icon name="info" size={16} className="mt-0.5 shrink-0" />
          <p><span className="font-semibold">{p.title}.</span> <span className="text-nav">{p.text}</span></p>
        </div>
      ))}

      {examples && result.proposals.length === 0 && (
        <div className="rounded-[20px] rounded-tl-md bg-white px-4 py-3">
          <p className="text-[15px]">I couldn&apos;t read that as an entry. Try one like these:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {examples.map((e) => (
              <button key={e} onClick={() => onTry(e)} className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px] transition-colors hover:bg-card">{e}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** One proposal: what will happen, optional wallet/category pickers, and the confirm button. */
function Card({ proposal: p, action, state, wallets, categories, onChange, onSave, onCancel }: {
  proposal: Proposal; action: Proposal["action"]; state: State;
  wallets: EntryResult["wallets"]; categories: EntryResult["categories"];
  onChange: (a: Proposal["action"]) => void; onSave: () => void; onCancel: () => void;
}) {
  const open = state.status === "ready" || state.status === "busy" || state.status === "error";
  const field = p.pickWallet;
  const value = (key: string) => (action as Record<string, unknown>)[key] as string | undefined;
  const proposed = (key: string) => (p.action as Record<string, unknown>)[key] as string | undefined;
  // The card's words follow the user's picks: "From Cash" becomes "From bKash" when they choose bKash.
  const walletName = (id?: string) => wallets.find((w) => w.id === id)?.name;
  const categoryName = (id?: string) => categories.find((c) => c.id === id)?.name ?? "category from your past entries";
  const lines = p.lines.map((l) => {
    let line = l;
    if (field && walletName(proposed(field)) && walletName(value(field))) line = line.replace(walletName(proposed(field))!, walletName(value(field))!);
    if (p.pickCategory) line = line.replace(categoryName(proposed("categoryId")), categoryName(value("categoryId")));
    return line;
  });

  return (
    <div className={cx("animate-rise-in rounded-[20px] rounded-tl-md bg-white px-4 py-3", state.status === "cancelled" && "opacity-60")}>
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-active text-primary"><Icon name={p.icon} size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{p.title}</p>
          {lines.map((l, i) => <p key={i} className="text-sm text-secondary">{l}</p>)}
          {p.warning && <p className="mt-1 text-sm text-amber">{p.warning}</p>}
        </div>
      </div>

      {open && (field || p.pickCategory) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {field && (
            <Picker
              label="Wallet" value={value(field) ?? ""} disabled={state.status === "busy"}
              options={walletOptions(wallets)}
              onChange={(v) => onChange({ ...action, [field]: v } as Proposal["action"])}
            />
          )}
          {p.pickCategory && (
            <Picker
              label="Category" value={value("categoryId") ?? ""} disabled={state.status === "busy"}
              options={[
                { value: "", label: "Pick for me", icon: "zap" },
                ...categories.filter((c) => c.kind === p.pickCategory).map((c) => ({ value: c.id, label: c.name, icon: c.icon })),
              ]}
              onChange={(v) => onChange({ ...action, categoryId: v || undefined } as Proposal["action"])}
            />
          )}
        </div>
      )}

      {open && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" icon={state.status === "busy" ? "loader" : "check"} disabled={state.status === "busy"} className={cx(state.status === "busy" && "[&_svg]:animate-spin")} onClick={onSave}>
            {p.button}
          </Button>
          <Button variant="secondary" size="sm" disabled={state.status === "busy"} onClick={onCancel}>Cancel</Button>
          {state.status === "error" && <span className="text-sm text-red">{state.text}</span>}
        </div>
      )}
      {state.status === "done" && (
        <p className="mt-2 flex animate-fade-in flex-wrap items-center gap-x-2 text-sm text-green">
          <Icon name="circle-check" size={16} />{state.text}
          <Link href={state.href} className="font-semibold text-blue hover:underline">View</Link>
        </p>
      )}
      {state.status === "cancelled" && <p className="mt-2 text-sm text-muted">Cancelled · nothing was saved</p>}
    </div>
  );
}
