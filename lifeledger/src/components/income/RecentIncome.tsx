"use client";
// Recent income on the Income page: the newest two come with the page, and "Load more" asks the API for the
// next ten (GET /api/transactions?type=INCOME&offset=…) until every income has been loaded.
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";

export type IncomeItem = { id: string; description: string; category: { name: string }; walletLabel: string; dateLabel: string; amountText: string };

const PAGE = 10;

export function RecentIncome({ initial, total }: { initial: IncomeItem[]; total: number }) {
  const [items, setItems] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const left = total - items.length;

  async function loadMore() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/transactions?type=INCOME&limit=${PAGE}&offset=${items.length}`);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as { transactions: IncomeItem[] };
      // Skip any entry already shown (an income added meanwhile shifts the pages by one).
      setItems((cur) => [...cur, ...page.transactions.filter((t) => !cur.some((c) => c.id === t.id))]);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3">
      <ul className="space-y-2">
        {items.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded-inner bg-white px-4 py-3 text-[13px]">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-bg text-green"><Icon name="arrow-down-left" size={16} /></span>
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{t.description}</b><span className="text-xs text-secondary">{t.category.name} · {t.walletLabel} · {t.dateLabel}</span></span>
            <b className="num text-green">{t.amountText}</b>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-secondary">
        <span aria-live="polite">Showing {items.length} of {total}</span>
        {left > 0 && (
          <button
            onClick={loadMore}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-full text-[13px] font-semibold text-blue hover:underline disabled:opacity-60"
          >
            {loading ? <><Icon name="loader" size={14} className="animate-spin" />Loading…</> : <>Load more<Icon name="chevron-down" size={14} /></>}
          </button>
        )}
      </div>
      {failed && <p className="mt-2 text-xs text-red">Could not load more. Try again.</p>}
    </div>
  );
}
