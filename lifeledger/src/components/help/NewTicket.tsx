"use client";
// "Contact support" form. While the person types, GET /api/help/suggest shows up to 3 articles that may
// already answer it (they can still send). POST /api/support/tickets opens the request and opens its page.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { Button, cx } from "@/components/ui/primitives";
import type { ArticleSummary } from "./types";
import { Picker } from "@/components/ui/Picker";

export function NewTicket({ categories, onClose }: { categories: Record<string, string>; onClose: () => void }) {
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [suggestions, setSuggestions] = useState<ArticleSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Suggest articles from the subject and the first part of the message, a moment after typing stops.
  useEffect(() => {
    const text = `${subject} ${message.slice(0, 200)}`.trim();
    if (text.length < 4) return;
    const timer = setTimeout(() => {
      api<ArticleSummary[]>(`/api/help/suggest?${new URLSearchParams({ q: text })}`).then(setSuggestions, () => setSuggestions([]));
    }, 400);
    return () => clearTimeout(timer);
  }, [subject, message]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!category) return setError("Choose what it is about.");
    setBusy(true);
    setError("");
    try {
      const t = await api<{ id: string }>("/api/support/tickets", { body: { category, subject, message } });
      router.push(`/support/${t.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Contact support" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <Field label="What is it about?">
          <Picker variant="field" label="What is it about?" value={category} onChange={setCategory} placeholder="Choose one" options={Object.entries(categories).map(([key, label]) => ({ value: key, label }))} />
        </Field>
        <Field label="Subject" hint="One line, e.g. “Statement import says every row is a duplicate”">
          <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={100} required minLength={5} />
        </Field>
        <Field label="Details" hint="What you did, what you expected, and what happened. Never send PINs, OTPs or passwords — we will never ask for them.">
          <textarea className={cx(inputClass, "h-32 py-2.5")} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} required minLength={20} />
        </Field>

        {suggestions.length > 0 && (
          <div className="rounded-[20px] bg-card p-4" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-semibold"><Icon name="lightbulb" size={16} />These guides might answer it right away</p>
            <ul className="mt-2 space-y-1.5">
              {suggestions.map((s) => (
                <li key={s.slug}>
                  <Link href={`/help/${s.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium text-blue hover:underline">
                    {s.title}<Icon name="external-link" size={13} />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-secondary">They open in a new tab, so nothing you typed here is lost.</p>
          </div>
        )}

        {error && <p className="rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
        <Button variant="primary" className="w-full" disabled={busy} icon={busy ? "loader" : "send"}>{busy ? "Sending…" : "Send to support"}</Button>
      </form>
    </Modal>
  );
}
