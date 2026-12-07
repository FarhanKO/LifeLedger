"use client";
// Buttons on the Emergency fund screen that change data or ask the server something:
// Add to fund (POST contributions), Explain this (GET explain), auto-transfer (POST auto-transfer),
// and the opening balance (PUT /api/emergency-fund). After a change the server page re-renders.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Chip } from "@/components/ui/primitives";

type Wallet = { id: string; name: string; balanceText: string };
type Kind = "add" | "explain" | "auto" | "opening";

const LABEL: Record<Kind, { text: string; icon: string; variant: "primary" | "soft" | "secondary" }> = {
  add: { text: "Add to fund", icon: "plus", variant: "primary" },
  explain: { text: "Explain this", icon: "sparkles", variant: "soft" },
  auto: { text: "Set up auto-transfer", icon: "refresh", variant: "secondary" },
  opening: { text: "Already saved before tracking?", icon: "pencil", variant: "secondary" },
};

export function FundButton({ kind, wallets = [], suggested = 0, opening = 0, size = "md", className }: { kind: Kind; wallets?: Wallet[]; suggested?: number; opening?: number; size?: "md" | "sm"; className?: string }) {
  const [open, setOpen] = useState(false);
  const l = LABEL[kind];
  return (
    <>
      <Button variant={l.variant} icon={l.icon} size={size} className={className} onClick={() => setOpen(true)}>{l.text}</Button>
      {open && kind === "explain" && <ExplainModal onClose={() => setOpen(false)} />}
      {open && kind !== "explain" && <MoneyModal kind={kind} wallets={wallets} suggested={suggested} opening={opening} onClose={() => setOpen(false)} />}
    </>
  );
}

function ExplainModal({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<{ label: string; text: string; source: string } | null>(null);
  const [error, setError] = useState("");
  // Load once when the dialog opens.
  useEffect(() => {
    api<{ label: string; text: string; source: string }>("/api/emergency-fund/explain").then(setData).catch((e) => setError(e.message));
  }, []);
  return (
    <Modal title="Your emergency fund, explained" onClose={onClose}>
      <Chip tone="violet" dot>Educational</Chip>
      {!data && !error && <p className="mt-4 text-sm text-secondary">Loading…</p>}
      {data && <p className="mt-4 text-[15px] leading-7">{data.text}</p>}
      {data && <p className="mt-4 text-xs text-secondary">{data.source} For personal advice, talk to a verified counsellor.</p>}
      {error && <p className="mt-4 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      <Button variant="soft" icon="users" href="/counsellors" className="mt-5 w-full">Talk to a counsellor</Button>
    </Modal>
  );
}

function MoneyModal({ kind, wallets, suggested, opening, onClose }: { kind: Exclude<Kind, "explain">; wallets: Wallet[]; suggested: number; opening: number; onClose: () => void }) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(kind === "opening" ? opening : suggested || ""));
  const [walletId, setWalletId] = useState(wallets.find((w) => w.name.includes("Bank"))?.id ?? wallets[0]?.id ?? "");
  const [day, setDay] = useState("7");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (kind === "add") {
        const r = await api<{ wallet: { name: string; balanceText: string }; fund: { savedText: string } }>("/api/emergency-fund/contributions", { body: { amount, walletId } });
        setDone(`Moved to the fund (now ${r.fund.savedText}). ${r.wallet.name} is now ${r.wallet.balanceText}. It is recorded in Transactions.`);
      } else if (kind === "auto") {
        const r = await api<{ message: string }>("/api/emergency-fund/auto-transfer", { body: { amount, walletId, dayOfMonth: Number(day) } });
        setDone(r.message);
      } else {
        await api("/api/emergency-fund", { method: "PUT", body: { openingBalance: amount || "0" } });
        onClose();
      }
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title = kind === "add" ? "Add to your emergency fund" : kind === "auto" ? "Monthly auto-transfer" : "Opening balance";
  return (
    <Modal title={title} onClose={onClose}>
      {done ? (
        <>
          <p className="rounded-[14px] bg-green-bg p-4 text-sm text-green">{done}</p>
          <Button variant="primary" className="mt-4 w-full" onClick={onClose}>Done</Button>
        </>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <Field label="Amount (৳)" hint={kind === "opening" ? "Money already in your fund before you started tracking. Everything after is counted from Transactions." : undefined}>
            <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </Field>
          {kind !== "opening" && (
            <Field label="From wallet">
              <select className={inputClass} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                {wallets.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.balanceText}</option>)}
              </select>
            </Field>
          )}
          {kind === "auto" && (
            <Field label="Day of the month" hint="Posted automatically on this day, and shown under Recurring entries in Transactions.">
              <input className={inputClass} type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
            </Field>
          )}
          {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <Button variant="primary" className="w-full" icon="check" disabled={busy}>{kind === "add" ? "Move money" : kind === "auto" ? "Start auto-transfer" : "Save"}</Button>
        </form>
      )}
    </Modal>
  );
}
