"use client";
// Help Center search and topics. Typing searches GET /api/help/articles?q=… (ranked on the server by
// support/rules.rankArticles); a topic chip narrows the list. With neither, articles are grouped by topic.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Card, cx } from "@/components/ui/primitives";
import type { ArticleSummary, HelpCenterData } from "./types";

export function HelpSearch({ initial }: { initial: HelpCenterData }) {
  const [data, setData] = useState(initial);
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [error, setError] = useState("");
  const loaded = useRef(""); // the query the shown results belong to ("" = what the server rendered)

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (topic) params.set("topic", topic);
    if (params.toString() === loaded.current) return;
    const timer = setTimeout(() => {
      loaded.current = params.toString();
      api<HelpCenterData>(`/api/help/articles?${params}`).then(setData, (e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, topic]);

  const filtering = Boolean(q.trim() || topic);

  return (
    <>
      <Card hero className="mt-6">
        <h2 className="text-xl font-semibold">How can we help?</h2>
        <p className="mt-1 text-sm text-nav">Search {initial.total} guides written for LifeLedger, or pick a topic.</p>
        <label className="mt-4 flex h-12 items-center gap-2.5 rounded-full bg-white px-4 text-sm text-secondary focus-within:ring-2 focus-within:ring-blue">
          <Icon name="search" size={18} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. import a bKash statement, safe to spend, cancel a session"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-primary outline-none placeholder:text-secondary"
            aria-label="Search help articles"
          />
          {q && <button onClick={() => setQ("")} aria-label="Clear search" className="grid size-7 place-items-center rounded-full hover:bg-card"><Icon name="x" size={15} /></button>}
        </label>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Topics">
          <TopicChip active={!topic} onClick={() => setTopic(null)}>All topics</TopicChip>
          {initial.topics.map((t) => (
            <TopicChip key={t.topic} active={topic === t.topic} onClick={() => setTopic(topic === t.topic ? null : t.topic)}>
              {t.topic} <span className="opacity-60">{t.count}</span>
            </TopicChip>
          ))}
        </div>
      </Card>

      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

      <div aria-live="polite" className="mt-6">
        {filtering ? (
          <>
            <p className="mb-3 text-sm text-secondary">
              {data.articles.length} {data.articles.length === 1 ? "article" : "articles"}
              {q.trim() && <> for “{q.trim()}”</>}{topic && <> in {topic}</>}
            </p>
            {data.articles.length === 0 ? (
              <Card className="py-10 text-center text-sm text-secondary">
                No guide matches that yet. Try other words, or <Link href="/support?new=1" className="font-semibold text-blue hover:underline">ask the support team</Link>.
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">{data.articles.map((a) => <ArticleCard key={a.slug} a={a} />)}</div>
            )}
          </>
        ) : (
          <div className="space-y-6">
            {initial.topics.map(({ topic: t }) => (
              <section key={t}>
                <h2 className="mb-3 text-base font-semibold">{t}</h2>
                <div className="grid gap-3 md:grid-cols-2">{initial.articles.filter((a) => a.topic === t).map((a) => <ArticleCard key={a.slug} a={a} />)}</div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function TopicChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cx("h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors", active ? "bg-ink text-white" : "bg-white hover:bg-active")}>
      {children}
    </button>
  );
}

export function ArticleCard({ a }: { a: ArticleSummary }) {
  return (
    <Link href={`/help/${a.slug}`} className="group flex gap-3 rounded-[20px] bg-card p-4 transition-colors hover:bg-active">
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-white"><Icon name="file-text" size={18} /></span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold group-hover:underline">{a.title}</span>
        <span className="mt-0.5 block text-[13px] leading-5 text-nav">{a.summary}</span>
      </span>
    </Link>
  );
}
