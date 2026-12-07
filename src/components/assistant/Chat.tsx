"use client";
// AI Money Assistant chat (Member 2 · Nafis). Questions go to POST /api/assistant; the server applies the guardrails,
// then asks Gemini (or the offline twin) over a read-only, masked snapshot. Every answer is labelled Educational.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Chip, Notice, cx } from "@/components/ui/primitives";
import type * as assistant from "@/server/ai/assistant";

type Message = Awaited<ReturnType<typeof assistant.thread>>["messages"][number];
type Ask = Awaited<ReturnType<typeof assistant.ask>>;

export function Chat({ threadId, initial, starters, left, mode }: { threadId: string | null; initial: Message[]; starters: string[]; left: number; mode: string }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [id, setId] = useState(threadId);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(left);
  const bottom = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  // Keep the newest message in view (braces: an effect may only return a clean-up function).
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || busy) return;
    setBusy(true);
    setError("");
    setQuestion("");
    setMessages((m) => [...m, { id: `local-${m.length}`, role: "user", text: q, guard: null, handoff: null, provider: null }]);
    try {
      const r = await api<Ask>("/api/assistant", { body: { question: q, threadId: id ?? undefined } });
      setMessages((m) => [...m, r.answer]);
      setRemaining((n) => Math.max(0, n - 1));
      if (!id) {
        setId(r.threadId);
        router.replace(`/assistant?id=${r.threadId}`, { scroll: false });
      }
      router.refresh(); // updates the conversation list
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[520px] flex-col">
      <div className="flex-1 space-y-4">
        {messages.length === 0 && (
          <div className="grid place-items-center gap-4 py-10 text-center">
            <span className="grid size-14 place-items-center rounded-[16px] bg-active"><Icon name="sparkles" size={26} /></span>
            <div>
              <p className="text-lg font-semibold">Ask anything about your money</p>
              <p className="mt-1 max-w-md text-sm text-secondary">I read your LifeLedger numbers (never your names, phone or account numbers) and explain them. I don&apos;t change anything or pick investments for you.</p>
            </div>
            <div className="flex max-w-2xl flex-wrap justify-center gap-2">
              {starters.map((s) => (
                <button key={s} onClick={() => ask(s)} className="rounded-full border border-line bg-white px-3.5 py-2 text-[13px] hover:bg-card">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-auto max-w-[85%] rounded-[20px] rounded-br-md bg-ink px-4 py-3 text-[15px] text-white sm:max-w-[70%]">{m.text}</div>
          ) : (
            <div key={m.id} className="max-w-[92%] sm:max-w-[80%]">
              <div className="rounded-[20px] rounded-bl-md bg-white px-4 py-3 text-[15px] leading-7 whitespace-pre-line">{m.text}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-1">
                <Chip tone="violet" dot>Educational</Chip>
                {m.guard === "OFF_TOPIC" && <Chip tone="neutral">Outside money topics</Chip>}
                {m.guard === "NO_PICKS" && <Chip tone="amber">No investment picks</Chip>}
                {m.provider && <span className="text-[11px] text-muted">{m.provider === "gemini" ? "Gemini" : "Offline answer"} · numbers from LifeLedger</span>}
                {m.handoff && (
                  <Link href="/counsellors" className="inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">
                    <Icon name="badge-check" size={13} />Ask a Verified Counsellor ({m.handoff})
                  </Link>
                )}
              </div>
            </div>
          ),
        )}
        {busy && <div className="w-fit rounded-[20px] bg-white px-4 py-3 text-sm text-secondary"><Icon name="loader" size={16} className="mr-2 inline animate-spin" />Reading your numbers…</div>}
        <div ref={bottom} />
      </div>

      <Notice className="mt-3">{error}</Notice>
      <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="sticky bottom-20 mt-4 flex items-center gap-2 rounded-full border border-line bg-white p-1.5 pl-5 shadow-sm lg:bottom-4">
        <input
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          placeholder={remaining > 0 ? "Ask about spending, bills, debts, goals or tax…" : "Today's questions are used up"}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          disabled={remaining === 0}
          aria-label="Your question"
        />
        <Button variant="primary" size="sm" icon="send" disabled={busy || remaining === 0 || question.trim().length < 2} className="!rounded-full">Ask</Button>
      </form>
      <p className={cx("mt-2 text-center text-[11px] text-muted")}>{remaining} question{remaining === 1 ? "" : "s"} left today · {mode === "live" ? "Gemini" : "offline mode"} · general education, not personal financial advice</p>
    </div>
  );
}

/** Delete a conversation from the list. */
export function DeleteThread({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button
      className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-white hover:text-red"
      aria-label="Delete conversation"
      onClick={async () => {
        if (!confirm("Delete this conversation?")) return;
        await api(`/api/assistant/${id}`, { method: "DELETE" });
        router.push("/assistant");
        router.refresh();
      }}
    >
      <Icon name="trash" size={13} />
    </button>
  );
}
