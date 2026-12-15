"use client";
// AI Money Assistant chat (Member 2 · Nafis). Questions go to POST /api/assistant; the server applies the guardrails,
// then asks Gemini (or the offline twin) over a read-only, masked snapshot. Every answer is labelled Educational.
// Motion: new bubbles rise in, a typing indicator shows while the answer is prepared, and a new answer appears word by
// word (tap it to show it all). Questions can also be spoken in Bangla or English (useVoiceInput).
// Quick entry: every message is first read as a possible entry ("rickshaw 50", "Arif ke 2000 dhar dilam") by
// POST /api/assistant/command. If it is one, the chat shows cards to confirm (EntryCards) instead of an answer.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { AiMark } from "@/components/ui/AiMark";
import { Icon } from "@/components/ui/Icon";
import { Button, Chip, Notice, cx } from "@/components/ui/primitives";
import type * as assistant from "@/server/ai/assistant";
import { EntryCards, type EntryResult } from "./EntryCards";
import { VOICE_LANGS, useVoiceInput, useVoiceLang } from "./useVoiceInput";

// Entry cards live only in this visit; questions and answers are saved in the conversation.
type Message = Awaited<ReturnType<typeof assistant.thread>>["messages"][number] & { entry?: EntryResult };
const ENTRY_STARTERS = ["rickshaw 50, lunch 120", "Arif ke 2000 dhar dilam"];
type Ask = Awaited<ReturnType<typeof assistant.ask>>;

export function Chat({ threadId, initial, starters, left, mode }: { threadId: string | null; initial: Message[]; starters: string[]; left: number; mode: string }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [id, setId] = useState(threadId);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(left);
  const [typingId, setTypingId] = useState<string | null>(null); // the new answer currently appearing word by word
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const loadedCount = initial.length; // messages after this index arrived in this visit and animate in

  const [lang, setLang] = useVoiceLang();
  const voice = useVoiceInput({
    lang,
    onText: setQuestion,
    // When listening stops, put the cursor at the end of the question so Enter sends it.
    onEnd: () => requestAnimationFrame(() => { const el = input.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }),
  });

  // Keep the newest message in view (braces: an effect may only return a clean-up function).
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  /** While an answer types itself out, follow it down the page — unless the user scrolled up to read. */
  function followTyping() {
    const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    if (nearBottom) bottom.current?.scrollIntoView({ block: "end" });
  }

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || busy) return;
    if (voice.listening) voice.stop();
    setBusy(true);
    setError("");
    setQuestion("");
    setTypingId(null);
    setMessages((m) => [...m, { id: `local-${m.length}`, role: "user", text: q, guard: null, handoff: null, provider: null }]);
    try {
      // An entry to add? Then show it to confirm, and don't spend one of today's questions.
      const { result } = await api<{ result: EntryResult | null }>("/api/assistant/command", { body: { text: q } });
      if (result) {
        setMessages((m) => [...m, { id: `entry-${m.length}`, role: "assistant", text: "", guard: null, handoff: null, provider: null, entry: result }]);
        return;
      }
      const r = await api<Ask>("/api/assistant", { body: { question: q, threadId: id ?? undefined } });
      setMessages((m) => [...m, r.answer]);
      setTypingId(r.answer.id);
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

  const langName = VOICE_LANGS.find((l) => l.key === lang)!.name;

  return (
    <div className="flex min-h-[520px] flex-col">
      <div className="flex-1 space-y-4">
        {messages.length === 0 && (
          <div className="grid place-items-center gap-4 py-10 text-center">
            <span className="grid size-14 animate-pop-in place-items-center rounded-[16px] bg-active"><AiMark size={28} accent /></span>
            <div className="animate-rise-in [animation-delay:60ms]">
              <p className="text-lg font-semibold">Ask anything, or add what you spent</p>
              <p className="mt-1 max-w-md text-sm text-secondary">I explain your LifeLedger numbers (never your names, phone or account numbers) and don&apos;t pick investments for you. Tell me an expense, income, IOU, goal or bill and I&apos;ll add it once you confirm. Type, or tap the mic and speak in Bangla or English.</p>
            </div>
            <div className="flex max-w-2xl flex-wrap justify-center gap-2">
              {[...starters, ...ENTRY_STARTERS].map((s, i) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  style={{ animationDelay: `${120 + i * 50}ms` }}
                  className={cx(
                    "animate-rise-in rounded-full border px-3.5 py-2 text-[13px] transition-[background-color,translate,scale] duration-150 hover:-translate-y-0.5 active:scale-95",
                    ENTRY_STARTERS.includes(s) ? "border-active bg-active hover:bg-[#cfdcf7]" : "border-line bg-white hover:bg-card",
                  )}
                >
                  {ENTRY_STARTERS.includes(s) && <Icon name="plus" size={13} className="mr-1 inline -translate-y-px" />}{s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => {
          const fresh = i >= loadedCount;
          if (m.role === "user") {
            return (
              <div key={m.id} className={cx("ml-auto max-w-[85%] origin-bottom-right rounded-[20px] rounded-br-md bg-ink px-4 py-3 text-[15px] text-white sm:max-w-[70%]", fresh && "animate-pop-in")}>
                {m.text}
              </div>
            );
          }
          if (m.entry) {
            return (
              <div key={m.id} className="flex max-w-[96%] items-start gap-2.5 sm:max-w-[80%]">
                <Avatar />
                <EntryCards result={m.entry} onTry={(t) => { setQuestion(t); input.current?.focus(); }} />
              </div>
            );
          }
          const typing = m.id === typingId;
          return (
            <div key={m.id} className={cx("flex max-w-[92%] items-start gap-2.5 sm:max-w-[80%]", fresh && "animate-rise-in")}>
              <Avatar />
              <div className="min-w-0">
                <div
                  className={cx("rounded-[20px] rounded-tl-md bg-white px-4 py-3 text-[15px] leading-7 whitespace-pre-line", typing && "cursor-pointer")}
                  onClick={typing ? () => setTypingId(null) : undefined}
                  title={typing ? "Tap to show the whole answer" : undefined}
                >
                  {typing ? <TypedText text={m.text} onTick={followTyping} onDone={() => setTypingId(null)} /> : m.text}
                </div>
                {/* Labels appear once the answer has finished typing. */}
                {!typing && (
                  <div className={cx("mt-1.5 flex flex-wrap items-center gap-2 pl-1", fresh && "animate-fade-in")}>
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
                )}
              </div>
            </div>
          );
        })}
        {busy && <Thinking />}
        <div ref={bottom} />
      </div>

      <Notice className="mt-3">{error}</Notice>

      <div className="sticky bottom-20 mt-4 lg:bottom-4">
        {/* Listening strip: shows the mic is live, in which language, and how to stop. */}
        {voice.listening && (
          <div className="mb-2 flex animate-rise-in items-center gap-3 rounded-full bg-ink px-4 py-2 text-[13px] text-white shadow-lg" role="status" aria-live="polite">
            <VoiceBars />
            <span className="min-w-0 flex-1 truncate">
              {voice.heard ? `Listening in ${langName}… I'll stop when you pause` : `Listening in ${langName}… speak now`}
            </span>
            <button type="button" onClick={voice.stop} className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold transition-colors hover:bg-white/25">Done</button>
          </div>
        )}
        {voice.error && !voice.listening && (
          <div className="mb-2 flex animate-rise-in items-start gap-2 rounded-[16px] bg-amber-bg px-4 py-2.5 text-[13px] text-amber shadow-sm" role="alert">
            <Icon name="mic-off" size={16} className="mt-0.5 shrink-0" />
            <span className="flex-1">{voice.error}</span>
            <button type="button" onClick={voice.clearError} aria-label="Dismiss"><Icon name="x" size={15} /></button>
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); ask(question); }}
          className={cx(
            "flex items-center gap-1.5 rounded-full border bg-white p-1.5 pl-5 shadow-sm transition-[border-color,box-shadow] duration-200",
            voice.listening ? "border-red shadow-[0_0_0_4px_rgba(229,72,77,0.12)]" : "border-line focus-within:border-blue focus-within:shadow-[0_0_0_4px_rgba(59,111,224,0.12)]",
          )}
        >
          <input
            ref={input}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
            placeholder={remaining === 0 ? "Today's questions are used up" : voice.listening ? `Listening… speak in ${langName}` : "Ask a question, or add: “lunch 120 bKash”…"}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            disabled={remaining === 0}
            aria-label="Your question"
          />
          {/* Speech language: tap to switch between Bangla and English. */}
          <button
            type="button"
            onClick={() => setLang(lang === "bn-BD" ? "en-US" : "bn-BD")}
            disabled={voice.listening || remaining === 0}
            className="h-8 shrink-0 rounded-full bg-card px-2.5 text-xs font-semibold text-nav transition-colors hover:bg-active disabled:opacity-50"
            title={`Voice language: ${langName} (tap to switch)`}
            aria-label={`Voice language ${langName}. Switch language`}
          >
            {VOICE_LANGS.find((l) => l.key === lang)!.short}
          </button>
          <MicButton
            supported={voice.supported}
            listening={voice.listening}
            disabled={busy || remaining === 0}
            onClick={() => (voice.listening ? voice.stop() : voice.start(question))}
          />
          <Button variant="primary" size="sm" icon={busy ? "loader" : "send"} disabled={busy || remaining === 0 || question.trim().length < 2} className={cx("!rounded-full", busy && "[&_svg]:animate-spin")}>
            Ask
          </Button>
        </form>
      </div>
      <p className={cx("mt-2 text-center text-[11px] text-muted")}>{remaining} question{remaining === 1 ? "" : "s"} left today · {mode === "live" ? "Gemini" : "offline mode"} · general education, not personal financial advice</p>
    </div>
  );
}

/** The assistant's small round avatar next to its answers. */
function Avatar() {
  return <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-active text-primary"><AiMark size={16} accent /></span>;
}

/** "Typing…" bubble: three bouncing dots and a short status line that moves on while the answer is prepared. */
const THINKING_STEPS = ["Reading your numbers…", "Thinking it through…", "Writing a plain answer…"];
function Thinking() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setStep((s) => Math.min(s + 1, THINKING_STEPS.length - 1)), 1500);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="flex animate-rise-in items-start gap-2.5" role="status" aria-live="polite">
      <Avatar />
      <div className="rounded-[20px] rounded-tl-md bg-white px-4 py-3">
        <span className="flex h-5 items-center gap-1" aria-hidden>
          {[0, 1, 2].map((d) => (
            <span key={d} className="size-2 animate-typing-dot rounded-full bg-nav" style={{ animationDelay: `${d * 0.16}s` }} />
          ))}
        </span>
        <span key={step} className="mt-0.5 block animate-fade-in text-xs text-secondary">{THINKING_STEPS[step]}</span>
      </div>
    </div>
  );
}

/**
 * Shows a new answer word by word (like it is being written), then calls onDone. Long answers reveal more words
 * per tick so every answer finishes in about two seconds. Splitting on spaces keeps Bangla letters whole.
 * Screen readers get the full text at once.
 */
function TypedText({ text, onTick, onDone }: { text: string; onTick: () => void; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const words = text.split(/(\s+)/); // keeps the spaces/newlines as their own pieces
  const callbacks = useRef({ onTick, onDone });
  useEffect(() => { callbacks.current = { onTick, onDone }; });

  useEffect(() => {
    const total = text.split(/(\s+)/).length;
    const step = Math.max(2, Math.ceil(total / 60));
    let count = 0;
    const t = window.setInterval(() => {
      count = Math.min(total, count + step);
      setShown(count);
      callbacks.current.onTick();
      if (count >= total) {
        window.clearInterval(t);
        callbacks.current.onDone();
      }
    }, 32);
    return () => window.clearInterval(t);
  }, [text]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.slice(0, shown).join("")}
        <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-caret bg-primary" />
      </span>
    </>
  );
}

/** Mic button: idle, listening (red with a pulsing ring) or unavailable in this browser. */
function MicButton({ supported, listening, disabled, onClick }: { supported: boolean; listening: boolean; disabled: boolean; onClick: () => void }) {
  const label = !supported ? "Voice input works in Chrome, Edge and Safari" : listening ? "Stop listening" : "Speak your question";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!supported || (disabled && !listening)}
      title={label}
      aria-label={label}
      aria-pressed={listening}
      className={cx(
        "relative grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] duration-200 active:scale-90 disabled:opacity-40",
        listening ? "bg-red text-white" : "bg-card text-nav hover:bg-active hover:text-primary",
      )}
    >
      {listening && <span className="absolute inset-0 animate-mic-ring rounded-full bg-red" aria-hidden />}
      <Icon name={listening ? "stop" : supported ? "mic" : "mic-off"} size={listening ? 13 : 17} className={cx("relative", listening && "fill-current")} />
    </button>
  );
}

/** Five little bars that bounce while the mic is on. */
function VoiceBars() {
  return (
    <span className="flex h-4 shrink-0 items-center gap-[3px]" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="h-full w-[3px] origin-center animate-voice-bar rounded-full bg-red" style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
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
