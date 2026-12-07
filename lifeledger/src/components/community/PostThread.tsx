"use client";
// One question with its replies: upvote, mark the most helpful answer (poster only), reply, report.
// Verified counsellors' answers carry the badge and link to their profile for booking.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, Card, Chip, cx } from "@/components/ui/primitives";
import type { Thread } from "./types";

export function PostThread({ initial, isCounsellor }: { initial: Thread; isCounsellor: boolean }) {
  const [t, setT] = useState(initial);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reporting, setReporting] = useState(false);

  const reload = async () => setT(await api<Thread>(`/api/forum/posts/${t.id}`));
  async function run(fn: () => Promise<unknown>) {
    setError("");
    try { await fn(); await reload(); } catch (e) { setError((e as Error).message); }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await run(() => api(`/api/forum/posts/${t.id}/replies`, { body: { body: reply } }));
    setReply("");
    setBusy(false);
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-4">
        <Card>
          <p className="flex flex-wrap items-center gap-2 text-xs text-secondary"><Chip tone="blue">{t.board}</Chip>{t.author} · {t.when}</p>
          <h2 className="mt-2 text-xl font-semibold">{t.title}</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-nav">{t.body}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <VoteButton votes={t.upvotes} voted={t.voted} disabled={t.mine} onClick={() => run(() => api("/api/forum/votes", { body: { targetId: t.id } }))} />
            {!t.mine && (t.reported ? <Chip>Reported for review</Chip> : <Button size="sm" variant="ghost" icon="flag" onClick={() => setReporting(true)}>Report</Button>)}
          </div>
        </Card>

        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <p className="text-sm font-semibold">{t.replies.length} {t.replies.length === 1 ? "reply" : "replies"}</p>
        {t.replies.map((r) => (
          <Card key={r.id} className={cx(r.accepted && "ring-2 ring-green")}>
            <p className="flex flex-wrap items-center gap-2 text-xs text-secondary">
              <b className="text-sm text-primary">{r.author}</b>
              {r.verified && <Chip tone="blue" dot>Verified Counsellor</Chip>}
              {r.accepted && <Chip tone="green" dot>Most helpful</Chip>}
              · {r.when}
            </p>
            <p className="mt-2 whitespace-pre-line text-sm">{r.body}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <VoteButton votes={r.upvotes} voted={r.voted} disabled={r.mine} onClick={() => run(() => api("/api/forum/votes", { body: { targetId: r.id } }))} />
              {t.mine && <Button size="sm" variant={r.accepted ? "soft" : "ghost"} icon="circle-check" onClick={() => run(() => api(`/api/forum/replies/${r.id}/accept`, { method: "PATCH" }))}>{r.accepted ? "Unmark" : "Mark most helpful"}</Button>}
              {r.counsellorId && !isCounsellor && <Button size="sm" variant="soft" icon="calendar" href={`/counsellors?book=${r.counsellorId}`}>Book {r.author}</Button>}
            </div>
          </Card>
        ))}

        <Card>
          <form onSubmit={send} className="space-y-3">
            <p className="text-sm font-semibold">{isCounsellor ? "Answer as a verified counsellor" : "Your reply"}</p>
            <textarea className={cx(inputClass, "h-24 py-2.5")} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} required placeholder="Share what worked for you…" />
            <Button variant="primary" disabled={busy || reply.trim().length < 2} icon={busy ? "loader" : "message"}>Post reply</Button>
          </form>
        </Card>
      </div>

      <div className="space-y-4">
        <Card hero>
          <p className="caption !text-blue">Need personal advice?</p>
          <p className="mt-2 text-[13px] text-nav">Community answers are general. For advice on your own numbers, book a verified counsellor.</p>
          <Button variant="primary" icon="users" href="/counsellors" className="mt-3 w-full">Find a counsellor</Button>
        </Card>
        <Button icon="chevron-left" href="/community" className="w-full">All questions</Button>
      </div>
      {reporting && <ReportModal postId={t.id} onClose={() => setReporting(false)} onDone={() => { setReporting(false); reload(); }} />}
    </div>
  );
}

function VoteButton({ votes, voted, disabled, onClick }: { votes: number; voted: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={disabled} title={disabled ? "You can't upvote your own writing" : voted ? "Remove upvote" : "Upvote"}
      className={cx("inline-flex h-9 items-center gap-1.5 rounded-[12px] px-3 text-sm font-semibold disabled:opacity-60", voted ? "bg-ink text-white" : "bg-white")}>
      <Icon name="thumbs-up" size={15} />{votes}
    </button>
  );
}

function ReportModal({ postId, onClose, onDone }: { postId: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try { await api(`/api/forum/posts/${postId}/report`, { body: { reason } }); onDone(); } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal title="Report this post" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="What is wrong?" hint="An admin reviews every report and can hide the post."><textarea className={cx(inputClass, "h-24 py-2.5")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required placeholder="Spam, a scam link, personal details…" /></Field>
        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="danger" icon="flag" className="w-full">Send report</Button>
      </form>
    </Modal>
  );
}
