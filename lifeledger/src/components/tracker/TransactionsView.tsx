"use client";
// Transactions screen (Figma 01): wallets, money buckets, filterable table, quick add, learned rule.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/api";
import { PageHeader } from "@/components/shell/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { BUCKET_BAR, BUCKET_TONE, Button, Card, Chip, IconTile, cx } from "@/components/ui/primitives";
import { useHeightTransition, useViewState } from "@/components/ui/Reveal";
import { DuplicatesModal } from "./DuplicatesModal";
import { EditTransactionModal } from "./EditTransactionModal";
import { ImportCsvModal } from "./ImportCsvModal";
import { QuickAdd } from "./QuickAdd";
import { RecurringCard } from "./RecurringCard";
import { RuleCard } from "./RuleCard";
import { BUCKETS, bucketLabel, type Category, type DuplicatePair, type Recurring, type Rule, type Summary, type Transaction, type TransactionList, type Wallet, type WalletList } from "./types";
import { WalletModal } from "./WalletModal";

type Props = {
  wallets: WalletList;
  summary: Summary;
  transactions: TransactionList;
  categories: Category[];
  rules: Rule[];
  recurring: Recurring[];
  today: string;
  monthRange: { from: string; to: string };
  initialQuery?: string; // ?q= from the top-bar search
};

const WALLET_ICON: Record<string, string> = { CASH: "banknote", MOBILE: "smartphone", BANK: "landmark" };
const PAGE = 10; // rows shown at first, and added by each "Load more" (Detailed view shows every loaded row)

export function TransactionsView({ wallets, summary, transactions, categories, rules, recurring, today, monthRange, initialQuery = "" }: Props) {
  const router = useRouter();
  // A search from the top bar looks through all time; otherwise the list opens on this month.
  const [filters, setFilters] = useState({ q: initialQuery, range: initialQuery ? "all" : "month", from: monthRange.from, to: today, categoryId: "", bucket: "", walletId: "" });
  const [list, setList] = useState(transactions);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [importing, setImporting] = useState(false);
  const [walletModal, setWalletModal] = useState<Wallet | "new" | null>(null);
  const [quickType, setQuickType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  // Duplicate review: how many pairs are open (header button), and the popup when it is shown.
  const [dupCount, setDupCount] = useState(0);
  const [review, setReview] = useState<{ pairs: DuplicatePair[]; intro?: string } | null>(null);
  // How many rows are on screen. New filters or a new view mode start again from the first page.
  const [visible, setVisible] = useViewState((mode) => (mode === "detailed" ? Infinity : PAGE), filters);
  const rowsRef = useHeightTransition<HTMLDivElement>(visible); // "Load more" and Simple ↔ Detailed slide the list open

  // Date-range presets for the filter pill.
  const ranges: Record<string, { label: string; from?: string; to?: string }> = {
    month: { label: `${Number(monthRange.from.slice(8))}–${Number(monthRange.to.slice(8))} ${new Date(monthRange.from).toLocaleString("en-GB", { month: "short" })}`, ...monthRange },
    week: { label: "Last 7 days", from: shiftDay(today, -6), to: today },
    all: { label: "All time" },
    custom: { label: "Custom…", from: filters.from, to: filters.to },
  };

  /** Re-query GET /api/transactions with the current filters. */
  const load = useCallback(async () => {
    const r = ranges[filters.range];
    const params = new URLSearchParams({ limit: "100" });
    if (filters.q) params.set("q", filters.q);
    if (r.from) params.set("from", r.from);
    if (r.to) params.set("to", r.to);
    for (const key of ["categoryId", "bucket", "walletId"] as const) if (filters[key]) params.set(key, filters[key]);
    setLoading(true);
    try {
      setList(await api<TransactionList>(`/api/transactions?${params}`));
      setError("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(load, filters.q ? 300 : 0); // small debounce while typing
    return () => clearTimeout(t);
  }, [load, filters.q]);

  const countDuplicates = useCallback(() => {
    api<{ count: number }>("/api/transactions/duplicates").then((r) => setDupCount(r.count)).catch(() => setDupCount(0));
  }, []);
  useEffect(countDuplicates, [countDuplicates]);

  /** After any change: reload the table and let the server re-render wallets, buckets and rules. */
  function changed() {
    load();
    router.refresh();
    countDuplicates();
  }

  async function openReview() {
    setReview({ pairs: (await api<{ pairs: DuplicatePair[] }>("/api/transactions/duplicates")).pairs });
  }

  /** Right after an entry is saved: if it looks like one already recorded, open the review for that pair. */
  async function checkNewEntry(transactionId: string) {
    const r = await api<{ count: number; pairs: DuplicatePair[] }>(`/api/transactions/duplicates?transactionId=${transactionId}`).catch(() => null);
    if (r?.count) setReview({ pairs: r.pairs, intro: "Saved — but it looks like something you already recorded." });
  }

  const newRule = rules.find((r) => r.status === "LEARNED");

  return (
    <>
      <PageHeader
        title="Transactions"
        subtitle={`Every taka in and out · ${summary.label}`}
        actions={
          <>
            <Button variant="soft" icon="arrow-right" href="/bills">Bills &amp; calendar</Button>
            {dupCount > 0 && <Button variant="soft" icon="copy" onClick={openReview}>Review duplicates ({dupCount})</Button>}
            <Button icon="upload" onClick={() => setImporting(true)}>Import CSV</Button>
            <Button variant="primary" icon="plus" onClick={() => document.getElementById("quick-add")?.scrollIntoView({ behavior: "smooth" })}>
              Add entry
            </Button>
          </>
        }
      />

      {/* Wallet row */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[1.75fr_1fr_1fr_1fr_1fr] lg:gap-4">
        <Card hero className="col-span-2 sm:col-span-3 lg:col-span-1">
          <p className="text-xs text-secondary">Spendable balance · {wallets.count} wallets</p>
          <p className="num mt-2 text-[32px] font-bold leading-none">{wallets.totalText}</p>
          <div className="mt-4 flex flex-wrap gap-4 text-[13px] font-medium">
            <span className="flex items-center gap-1.5">
              <span className="grid size-5 place-items-center rounded-md bg-green-bg text-green"><Icon name="arrow-up-right" size={13} /></span>
              {summary.incomeText} in
            </span>
            <span className="flex items-center gap-1.5">
              <span className="grid size-5 place-items-center rounded-md bg-red-bg text-red"><Icon name="arrow-down-left" size={13} /></span>
              {summary.spentText} out
            </span>
          </div>
        </Card>
        {wallets.wallets.map((w) => (
          <button key={w.id} onClick={() => setWalletModal(w)} className="rounded-[24px] bg-card p-5 text-left transition-colors hover:bg-active sm:rounded-outer" title={`Edit ${w.name}`}>
            <p className="flex items-center gap-2 text-[15px] font-medium">
              <span className="grid size-7 place-items-center rounded-lg bg-white"><Icon name={WALLET_ICON[w.type]} size={15} /></span>
              {w.name}
            </p>
            <p className="num mt-4 text-xl font-bold sm:text-2xl">{w.balanceText}</p>
            <p className="mt-2 truncate text-xs text-secondary">{w.subtitle}</p>
          </button>
        ))}
      </div>
      <button onClick={() => setWalletModal("new")} className="mt-2 flex items-center gap-1.5 px-1 text-[13px] font-medium text-blue hover:underline">
        <Icon name="plus" size={14} /> Add wallet
      </button>

      {/* Money buckets */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Money buckets · {summary.label.split(" ")[0]}</h2>
          <p className="text-[13px] text-secondary">
            Income {summary.incomeText} · Spent {summary.spentText} · Surplus {summary.surplusText}
          </p>
        </div>
        <div className="mt-4 flex h-3 gap-1">
          {summary.buckets.filter((b) => b.amount > 0).map((b) => (
            <div key={b.bucket} className={cx("rounded-full", BUCKET_BAR[b.bucket])} style={{ width: `${b.percent}%` }} title={`${b.label} ${b.amountText}`} />
          ))}
          {summary.spent === 0 && <div className="w-full rounded-full bg-white" />}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
          {summary.buckets.map((b) => (
            <span key={b.bucket} className="flex items-center gap-2">
              <span className={cx("size-2 rounded-full", BUCKET_BAR[b.bucket])} />
              <span className="text-secondary">{b.label}</span>
              <span className="num font-semibold">{b.amountText} · {b.percent}%</span>
            </span>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_324px]">
        {/* Transactions table */}
        <Card className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <label className="flex h-11 min-w-[150px] flex-1 items-center gap-2 rounded-[14px] bg-white px-3.5 text-sm sm:max-w-[150px]">
              <Icon name="search" size={17} className="text-secondary" />
              <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-secondary" placeholder='Search "Pathao"' value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
            </label>
            <FilterSelect icon="calendar" value={filters.range} onChange={(range) => setFilters({ ...filters, range })} options={Object.entries(ranges).map(([value, r]) => ({ value, label: r.label }))} />
            <FilterSelect value={filters.categoryId} onChange={(categoryId) => setFilters({ ...filters, categoryId })} options={[{ value: "", label: "Category" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
            <FilterSelect value={filters.bucket} onChange={(bucket) => setFilters({ ...filters, bucket })} options={[{ value: "", label: "Bucket" }, ...BUCKETS.map((b) => ({ value: b.value, label: b.label }))]} />
            <FilterSelect value={filters.walletId} onChange={(walletId) => setFilters({ ...filters, walletId })} options={[{ value: "", label: "Wallet" }, ...wallets.wallets.map((w) => ({ value: w.id, label: w.name }))]} />
          </div>
          {filters.range === "custom" && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <input type="date" aria-label="From" className="h-10 rounded-[12px] bg-white px-3" value={filters.from} max={filters.to} onChange={(e) => e.target.value && setFilters({ ...filters, from: e.target.value })} />
              <span className="text-secondary">to</span>
              <input type="date" aria-label="To" className="h-10 rounded-[12px] bg-white px-3" value={filters.to} min={filters.from} onChange={(e) => e.target.value && setFilters({ ...filters, to: e.target.value })} />
            </div>
          )}

          <div className="mt-4 hidden grid-cols-[64px_1fr_124px_96px_92px] gap-3 px-1 text-[11px] font-medium uppercase tracking-wider text-muted md:grid">
            <span>Date</span><span>Description</span><span>Bucket</span><span>Wallet</span><span className="text-right">Amount</span>
          </div>
          <div ref={rowsRef} className={cx("mt-1 divide-y divide-line transition-opacity", loading && "opacity-60")}>
            {list.transactions.slice(0, visible).map((t) => (
              <button key={t.id} onClick={() => setEditing(t)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-1 py-2.5 text-left hover:bg-white/50 md:grid-cols-[64px_1fr_124px_96px_92px]">
                <span className="hidden text-[13px] text-secondary md:block">{t.dateLabel}</span>
                <span className="flex min-w-0 items-center gap-3">
                  <IconTile name={t.category.icon} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium">{t.description}</span>
                    <span className="flex items-center gap-1 truncate text-xs text-secondary">
                      <span className="md:hidden">{t.dateLabel} · </span>
                      {t.category.name}
                      {t.autoCategorized && <span className="flex items-center gap-1 text-blue">· <Icon name="sparkles" size={12} /> Auto-categorized</span>}
                      {!t.autoCategorized && t.recurring && <span> · Recurring</span>}
                      {t.onStatement && t.source !== "IMPORT" && (
                        // Confirmed by an imported bank/bKash statement. Phones show only the tick, so it isn't cut off.
                        <span className="flex shrink-0 items-center gap-1 text-green" title="Confirmed by an imported statement">
                          · <Icon name="check" size={12} /><span className="hidden sm:inline">On statement</span>
                        </span>
                      )}
                    </span>
                  </span>
                </span>
                <span className="hidden md:block">
                  {t.bucket ? <Chip tone={BUCKET_TONE[t.bucket]} dot>{bucketLabel(t.bucket)}</Chip> : <Chip dot>Income</Chip>}
                </span>
                <span className="hidden truncate text-[13px] md:block">{t.walletLabel}</span>
                <span className={cx("num text-right text-[15px] font-semibold", t.type === "INCOME" && "text-green")}>{t.amountText}</span>
              </button>
            ))}
          </div>
          {list.transactions.length === 0 && !loading && (
            <div className="grid place-items-center rounded-inner bg-white py-10 text-center text-sm text-secondary">
              <Icon name="search" size={22} />
              <p className="mt-2">No transactions match these filters.</p>
            </div>
          )}
          {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">Showing {Math.min(visible, list.count)} of {list.total} · click a row to edit or delete it</p>
            {visible < list.count && (
              <Button size="sm" variant="soft" icon="chevron-down" onClick={() => setVisible(visible + PAGE)}>
                Load {Math.min(PAGE, list.count - visible)} more
              </Button>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <QuickAdd type={quickType} setType={setQuickType} wallets={wallets.wallets} categories={categories} today={today} onSaved={(id) => { changed(); checkNewEntry(id); }} />
          {newRule && <RuleCard rule={newRule} allRules={rules} onChanged={changed} />}
          <RecurringCard rules={recurring} onChanged={changed} />
        </div>
      </div>

      {editing && <EditTransactionModal tx={editing} wallets={wallets.wallets} categories={categories} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); changed(); }} />}
      {importing && (
        <ImportCsvModal
          wallets={wallets.wallets}
          onClose={() => setImporting(false)}
          onImported={changed}
          onReview={(pairs, intro) => { setImporting(false); setReview({ pairs, intro }); }}
        />
      )}
      {review && <DuplicatesModal pairs={review.pairs} intro={review.intro} onClose={() => setReview(null)} onChanged={changed} />}
      {walletModal && <WalletModal wallet={walletModal === "new" ? null : walletModal} onClose={() => setWalletModal(null)} onSaved={() => { setWalletModal(null); changed(); }} />}
    </>
  );
}

function shiftDay(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A pill-shaped <select> like the Figma filter dropdowns. */
function FilterSelect({ value, onChange, options, icon }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; icon?: string }) {
  return (
    <label className="relative flex h-11 items-center gap-2 rounded-[14px] bg-white pl-3.5 pr-8 text-sm font-medium">
      {icon && <Icon name={icon} size={16} />}
      <select className={cx("appearance-none truncate bg-transparent outline-none", icon ? "w-[72px]" : "w-[60px]")} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Icon name="chevron-down" size={16} className="pointer-events-none absolute right-3" />
    </label>
  );
}
