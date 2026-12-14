"use client";
// "News & reads" card on the dashboard: Bangladeshi business news from NewsData.io, with the user's own
// money topics first (the order and the "why" chip come from the Insights Engine's rules).
// Refresh asks the server to fetch now; the server allows that once every 30 minutes.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { ShowMore } from "@/components/ui/Reveal";
import { Button, Chip } from "@/components/ui/primitives";

export type NewsItem = { id: string; title: string; description: string | null; link: string; source: string; topic: string; why: string | null; publishedLabel: string };
export type NewsStatus = { mode: string; updatedLabel: string | null; waitMinutes: number };

export function NewsReads({ items, status }: { items: NewsItem[]; status: NewsStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    setBusy(true);
    setMessage("");
    try {
      const r = await api<{ fetched: number }>("/api/insights/news", { method: "POST" });
      setMessage(`Fetched ${r.fetched} article${r.fetched === 1 ? "" : "s"}.`);
      router.refresh(); // re-render the dashboard with the new list
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const source = status.mode === "live" ? "NewsData.io" : "Sample feed (offline)";
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">News &amp; reads</h2>
          <p className="mt-0.5 text-sm text-secondary">
            Bangladesh business news, your money topics first · {source}
            {status.updatedLabel && ` · updated ${status.updatedLabel}`}
          </p>
        </div>
        <Button size="sm" icon={busy ? "loader" : "refresh"} onClick={refresh} disabled={busy || status.waitMinutes > 0}
          title={status.waitMinutes > 0 ? `You can refresh again in ${status.waitMinutes} min` : "Fetch the latest news"}>
          {busy ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {message && <p className="mt-2 text-xs text-blue">{message}</p>}

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-secondary">No news saved yet. Press Refresh to fetch today&apos;s headlines.</p>
      ) : (
        <ShowMore
          initial={4}
          noun="more articles"
          className="mt-4 grid gap-3 md:grid-cols-2"
          items={items.map((n) => (
            <a key={n.id} href={n.link} target="_blank" rel="noopener noreferrer" className="group flex flex-col rounded-inner bg-white p-4">
              <span className="flex items-start justify-between gap-3">
                <span className="text-sm font-semibold leading-5 group-hover:underline">{n.title}</span>
                <Icon name="external-link" size={15} className="mt-0.5 shrink-0 text-muted" />
              </span>
              {n.description && <span className="mt-1.5 line-clamp-2 text-xs leading-5 text-nav">{n.description}</span>}
              <span className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-xs text-secondary">
                {n.why ? <Chip tone="blue">{n.why}</Chip> : <Chip className="capitalize">{n.topic}</Chip>}
                <span>{n.source} · {n.publishedLabel}</span>
              </span>
            </a>
          ))}
        />
      )}
    </>
  );
}
