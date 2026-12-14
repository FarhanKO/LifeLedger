"use client";
// Quick add card (Figma 01, right column). Typing a description asks GET /api/categorize for the
// category; leaving "Auto" lets the server categorise, picking one by hand teaches the categoriser.
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { BUCKET_TONE, Button, Card, Chip, cx } from "@/components/ui/primitives";
import { BUCKETS, METHODS, bucketLabel, type Category, type Suggestion, type Wallet } from "./types";

type Props = {
  type: "EXPENSE" | "INCOME";
  setType: (t: "EXPENSE" | "INCOME") => void;
  wallets: Wallet[];
  categories: Category[];
  today: string;
  onSaved: (transactionId: string) => void; // the parent then checks it for a duplicate
};

const rowClass = "flex h-12 items-center gap-3 rounded-[14px] bg-white px-3.5 text-sm";

export function QuickAdd({ type, setType, wallets, categories, today, onSaved }: Props) {
  const [amount, setAmount] = useState("");
  const [walletId, setWalletId] = useState(wallets.find((w) => w.name === "bKash")?.id ?? wallets[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(""); // "" = automatic
  const [bucket, setBucket] = useState(""); // "" = the category's default bucket
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState(""); // "" = from the wallet (bKash wallet → bKash)
  const [note, setNote] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [fetched, setFetched] = useState<Suggestion | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Ask the server which category this description gets (learned rules + built-in keywords).
  const wantsSuggestion = type === "EXPENSE" && description.trim().length >= 2;
  useEffect(() => {
    if (!wantsSuggestion) return;
    const timer = setTimeout(() => {
      api<Suggestion>(`/api/categorize?description=${encodeURIComponent(description.trim())}`).then(setFetched).catch(() => setFetched(null));
    }, 300);
    return () => clearTimeout(timer);
  }, [description, wantsSuggestion]);
  // Only use an answer that belongs to what is typed now.
  const suggestion = wantsSuggestion && fetched?.description === description.trim() ? fetched : null;

  const autoCategory = suggestion?.matched ? categories.find((c) => c.id === suggestion.category.id) : undefined;
  const category = categories.find((c) => c.id === categoryId) ?? autoCategory;
  const shownBucket = bucket || category?.bucket || "";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await api<{ transaction: { id: string; description: string; amountText: string; category: { name: string } }; wallet: { name: string; balanceText: string } }>("/api/transactions", {
        body: {
          type,
          amount,
          walletId,
          description,
          date,
          categoryId: categoryId || undefined,
          bucket: type === "EXPENSE" && bucket ? bucket : undefined,
          method: method || undefined,
          note: note.trim() || undefined,
          repeatMonthly: repeat || undefined,
        },
      });
      setStatus({ ok: true, text: `Saved ${res.transaction.amountText} · ${res.transaction.category.name}. ${res.wallet.name} is now ${res.wallet.balanceText}.` });
      setAmount("");
      setDescription("");
      setCategoryId("");
      setBucket("");
      setMethod("");
      setNote("");
      setRepeat(false);
      onSaved(res.transaction.id);
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form id="quick-add" onSubmit={save} className="space-y-2.5 scroll-mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Quick add</h2>
          <div className="flex rounded-full bg-white p-1 text-[13px] font-medium">
            {(["EXPENSE", "INCOME"] as const).map((t) => (
              <button key={t} type="button" onClick={() => { setType(t); setCategoryId(""); }} className={cx("rounded-full px-3 py-1", type === t ? "bg-ink text-white" : "text-secondary")}>
                {t === "EXPENSE" ? "Expense" : "Income"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-[16px] bg-white px-4 py-3">
          <div className="flex items-center justify-between text-xs text-secondary">
            <span>Amount</span>
            <select className="bg-transparent text-right text-[13px] text-secondary outline-none" value={walletId} onChange={(e) => setWalletId(e.target.value)} aria-label="Wallet">
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="mt-1 flex items-center gap-1 text-2xl font-bold">
            <span>৳</span>
            <input className="num w-full bg-transparent outline-none placeholder:text-muted" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required aria-label="Amount" />
          </div>
        </div>

        <label className={rowClass}>
          <Icon name="pencil" size={17} className="text-secondary" />
          <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-secondary" placeholder={type === "EXPENSE" ? "What for? e.g. Pathao" : "From? e.g. Upwork payout"} value={description} onChange={(e) => setDescription(e.target.value)} required />
        </label>

        <label className={rowClass}>
          <Icon name="car" size={17} className="text-secondary" />
          <span className="text-secondary">Category</span>
          <select className="ml-auto max-w-[150px] bg-transparent text-right font-medium outline-none" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{autoCategory ? `${autoCategory.name} · auto` : "Auto"}</option>
            {categories.filter((c) => c.kind === type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>

        <label className={rowClass}>
          <Icon name="calendar" size={17} className="text-secondary" />
          <span className="text-secondary">Date</span>
          <input type="date" className="ml-auto bg-transparent text-right font-medium outline-none" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>

        {type === "EXPENSE" && (
          <label className={rowClass}>
            <Icon name="target" size={17} className="text-secondary" />
            <span className="text-secondary">Bucket</span>
            {!bucket && shownBucket ? (
              <span className="ml-auto"><Chip tone={BUCKET_TONE[shownBucket]} dot>{bucketLabel(shownBucket)} · auto</Chip></span>
            ) : null}
            <select className={cx("bg-transparent text-right font-medium outline-none", !bucket && shownBucket ? "w-5" : "ml-auto")} value={bucket} onChange={(e) => setBucket(e.target.value)} aria-label="Bucket">
              <option value="">{shownBucket ? "" : "Auto"}</option>
              {BUCKETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </label>
        )}

        <label className={rowClass}>
          <Icon name="credit-card" size={17} className="text-secondary" />
          <span className="text-secondary">{type === "EXPENSE" ? "Paid with" : "Received via"}</span>
          <select className="ml-auto bg-transparent text-right font-medium outline-none" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method">
            <option value="">From wallet</option>
            {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>

        <label className={rowClass}>
          <Icon name="message" size={17} className="text-secondary" />
          <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-secondary" placeholder="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </label>

        <label className="flex items-center gap-2 px-1 py-1 text-[13px] text-secondary">
          <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="size-4 accent-ink" />
          Repeat every month on this date
        </label>

        <Button variant="primary" className="w-full" icon={busy ? "loader" : "check"} disabled={busy}>Save entry</Button>
        {status && <p className={cx("rounded-[12px] px-3 py-2 text-xs", status.ok ? "bg-green-bg text-green" : "bg-red-bg text-red")}>{status.text}</p>}
      </form>
    </Card>
  );
}
