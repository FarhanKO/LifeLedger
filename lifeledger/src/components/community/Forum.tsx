"use client";
// Community forum list: topic boards, search, upvotes and "Ask a question" (anonymous by default).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { ExpandCard, WhenOpen } from "@/components/ui/ExpandCard";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import { BOARDS, type PostSummary } from "./types";
import { Picker } from "@/components/ui/Picker";

export function Forum({ initial, initialBoard, canPost }: { initial: PostSummary[]; initialBoard: string; canPost: boolean }) {
  const [posts, setPosts] = useState(initial);
  const [board, setBoard] = useState(initialBoard);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const lastQuery = useRef(initialBoard ? new URLSearchParams({ board: initialBoard }).toString() : ""); // what the server already loaded

  useEffect(() => {
    const params = new URLSearchParams();
    if (board) params.set("board", board);
    if (q.trim()) params.set("q", q.trim());
    if (params.toString() === lastQuery.current) return;
    lastQuery.current = params.toString();
    const timer = setTimeout(() => api<PostSummary[]>(`/api/forum/posts?${params}`).then(setPosts).catch((e) => setError(e.message)), 300);
    return () => clearTimeout(timer);
  }, [board, q]);

  async function vote(p: PostSummary) {
    try {
      const r = await api<{ voted: boolean; upvotes: number }>("/api/forum/votes", { body: { targetId: p.id } });
      setPosts((all) => all.map((x) => (x.id === p.id ? { ...x, voted: r.voted, upvotes: r.upvotes } : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-[14px] bg-card px-3.5 text-sm text-secondary sm:max-w-[280px]">
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" className="min-w-0 flex-1 bg-transparent text-primary outline-none placeholder:text-secondary" aria-label="Search questions" />
        </label>
        {["", ...BOARDS].map((b) => (
          <button key={b || "all"} onClick={() => setBoard(b)} className={cx("h-11 rounded-[14px] px-4 text-sm font-medium", board === b ? "bg-ink text-white" : "bg-card")}>{b || "All boards"}</button>
        ))}
        {canPost && <Button variant="primary" icon="plus" className="sm:ml-auto" onClick={() => setAsking(true)}>Ask a question</Button>}
      </div>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}

      <div className="mt-4 space-y-3">
        {posts.length === 0 && <Card className="py-10 text-center text-sm text-secondary">No questions here yet{q ? " for this search" : ""}.</Card>}
        {posts.map((p) => (
          // Title and counts stay in view; the opening lines of the question show on hover or click.
          <ExpandCard key={p.id} hover className="flex gap-4">
            <button onClick={() => vote(p)} disabled={p.mine} title={p.mine ? "Your own post" : p.voted ? "Remove upvote" : "Upvote"}
              className={cx("flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] text-xs font-semibold", p.voted ? "bg-ink text-white" : "bg-white")}>
              <Icon name="thumbs-up" size={16} />{p.upvotes}
            </button>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-xs text-secondary"><Chip tone="blue">{p.board}</Chip>{p.author} · {p.when}</p>
              <Link href={`/community/${p.id}`} className="mt-1.5 block text-[15px] font-semibold hover:underline">{p.title}</Link>
              <WhenOpen><p className="mt-1 line-clamp-3 text-[13px] text-nav">{p.excerpt}</p></WhenOpen>
              <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-secondary">
                <span className="flex items-center gap-1"><Icon name="message" size={14} />{p.replyCount} {p.replyCount === 1 ? "reply" : "replies"}</span>
                {p.topReply?.verified && <Chip tone="blue" dot>Verified Counsellor answered</Chip>}
                {p.topReply?.accepted && <span className="flex items-center gap-1 text-green"><Icon name="circle-check" size={14} />Answer accepted</span>}
              </p>
            </div>
          </ExpandCard>
        ))}
      </div>
      {asking && <AskModal defaultBoard={board || "Budgeting"} onClose={() => setAsking(false)} />}
    </>
  );
}

function AskModal({ defaultBoard, onClose }: { defaultBoard: string; onClose: () => void }) {
  const router = useRouter();
  const [board, setBoard] = useState(defaultBoard);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api<{ id: string }>("/api/forum/posts", { body: { board, title, body, anonymous } });
      router.push(`/community/${p.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Ask the community" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Board">
          <Picker variant="field" label="Board" value={board} onChange={setBoard} options={BOARDS.map((b) => ({ value: b, label: b }))} />
        </Field>
        <Field label="Your question"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required placeholder="How do I budget when Upwork pays irregularly?" /></Field>
        <Field label="Details"><textarea className={cx(inputClass, "h-28 py-2.5")} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} required /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="size-4 accent-ink" />Post anonymously (recommended — finances are personal)</label>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" className="w-full" disabled={busy} icon={busy ? "loader" : undefined}>Post question</Button>
      </form>
    </Modal>
  );
}
