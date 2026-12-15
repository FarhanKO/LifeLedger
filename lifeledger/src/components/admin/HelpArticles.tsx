"use client";
// Admin · Help Center articles: write, edit, publish/hide and delete (POST / PATCH / DELETE /api/admin/help/articles).
// "Helpful" counts show which guides need rewriting.
import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/api";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import { Picker } from "@/components/ui/Picker";

export type AdminArticle = {
  id: string; slug: string; topic: string; title: string; summary: string; body: string; keywords: string[];
  audience: "ALL" | "USER" | "COUNSELLOR"; linkHref: string | null; sortOrder: number; published: boolean;
  helpfulYes: number; helpfulNo: number; updated: string;
};

const AUDIENCE = { ALL: "Everyone", USER: "Users", COUNSELLOR: "Counsellors" } as const;

export function HelpArticles({ articles, topics }: { articles: AdminArticle[]; topics: readonly string[] }) {
  const [editing, setEditing] = useState<AdminArticle | "new" | null>(null);
  const { run, busy, error } = useAction();

  const togglePublished = (a: AdminArticle) => run(() => api(`/api/admin/help/articles/${a.id}`, { method: "PATCH", body: { published: !a.published } }));
  const remove = (a: AdminArticle) => {
    if (confirm(`Delete “${a.title}”? This cannot be undone. (Hide it instead to keep it as a draft.)`)) run(() => api(`/api/admin/help/articles/${a.id}`, { method: "DELETE" }));
  };

  return (
    <>
      <div className="mt-6 flex justify-end"><Button variant="primary" icon="plus" onClick={() => setEditing("new")}>New article</Button></div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {topics.map((topic) => {
        const rows = articles.filter((a) => a.topic === topic);
        if (rows.length === 0) return null;
        return (
          <section key={topic} className="mt-6">
            <h2 className="mb-3 text-base font-semibold">{topic}</h2>
            <Card className="!p-3 sm:!p-4">
              <ul className="space-y-2">
                {rows.map((a) => {
                  const votes = a.helpfulYes + a.helpfulNo;
                  return (
                    <li key={a.id} className="flex flex-col gap-3 rounded-inner bg-white p-4 md:flex-row md:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link href={`/help/${a.slug}`} className="text-[15px] font-semibold hover:underline">{a.title}</Link>
                          {!a.published && <Chip tone="amber">Hidden</Chip>}
                          {a.audience !== "ALL" && <Chip tone="violet">{AUDIENCE[a.audience]} only</Chip>}
                        </p>
                        <p className="mt-1 text-xs text-secondary">
                          /help/{a.slug} · updated {a.updated} · {votes === 0 ? "no votes yet" : `${Math.round((a.helpfulYes / votes) * 100)}% helpful (${votes} votes)`}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="sm" icon="pencil" onClick={() => setEditing(a)}>Edit</Button>
                        <Button size="sm" icon={a.published ? "eye" : "check"} disabled={busy} onClick={() => togglePublished(a)}>{a.published ? "Hide" : "Publish"}</Button>
                        <Button size="sm" variant="danger" icon="trash" disabled={busy} onClick={() => remove(a)}>Delete</Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        );
      })}
      {editing && <ArticleForm article={editing === "new" ? null : editing} topics={topics} onClose={() => setEditing(null)} />}
    </>
  );
}

function ArticleForm({ article, topics, onClose }: { article: AdminArticle | null; topics: readonly string[]; onClose: () => void }) {
  const [form, setForm] = useState({
    title: article?.title ?? "", slug: article?.slug ?? "", topic: article?.topic ?? topics[0], summary: article?.summary ?? "", body: article?.body ?? "",
    keywords: article?.keywords.join(", ") ?? "", audience: article?.audience ?? "ALL", linkHref: article?.linkHref ?? "", sortOrder: String(article?.sortOrder ?? 0),
  });
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  // A new article's address follows its title until the admin types their own.
  const autoSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      ...form,
      keywords: form.keywords.split(",").map((k) => k.trim()).filter(Boolean),
      linkHref: form.linkHref.trim() || null,
      sortOrder: Number(form.sortOrder) || 0,
    };
    run(() => (article ? api(`/api/admin/help/articles/${article.id}`, { method: "PATCH", body }) : api("/api/admin/help/articles", { body })), onClose);
  }

  return (
    <Modal title={article ? "Edit article" : "New article"} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        <Field label="Title">
          <input className={inputClass} value={form.title} required minLength={5} maxLength={100}
            onChange={(e) => setForm({ ...form, title: e.target.value, slug: article ? form.slug : autoSlug(e.target.value) })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Address" hint="/help/<this>"><input className={inputClass} value={form.slug} onChange={set("slug")} required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></Field>
          <Field label="Topic"><Picker variant="field" label="Topic" value={form.topic} onChange={(v) => setForm({ ...form, topic: v })} options={topics.map((t) => ({ value: t, label: t }))} /></Field>
        </div>
        <Field label="Summary" hint="One sentence shown in lists and search results"><input className={inputClass} value={form.summary} onChange={set("summary")} required minLength={10} maxLength={200} /></Field>
        <Field label="Article" hint="Blank line between paragraphs · “## ” starts a heading · “- ” starts a bullet point">
          <textarea className={cx(inputClass, "h-64 py-2.5 font-mono text-[13px]")} value={form.body} onChange={set("body")} required minLength={20} maxLength={8000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Search keywords" hint="Comma-separated"><input className={inputClass} value={form.keywords} onChange={set("keywords")} /></Field>
          <Field label="Who sees it">
            <Picker variant="field" label="Who sees it" value={form.audience} onChange={(v) => setForm({ ...form, audience: v as typeof form.audience })} options={Object.entries(AUDIENCE).map(([k, v]) => ({ value: k, label: v }))} />
          </Field>
          <Field label="Order in topic"><input className={inputClass} inputMode="numeric" value={form.sortOrder} onChange={set("sortOrder")} /></Field>
        </div>
        <Field label="Page it explains (optional)" hint="An app page, e.g. /bills — shown as “Open this page”"><input className={inputClass} value={form.linkHref} onChange={set("linkHref")} /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" className="w-full" disabled={busy} icon={busy ? "loader" : "check"}>{article ? "Save changes" : "Publish article"}</Button>
      </form>
    </Modal>
  );
}
