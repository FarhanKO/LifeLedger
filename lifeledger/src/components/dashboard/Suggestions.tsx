"use client";
// Suggestion cards from the Insights Engine. Each has 👍 (accept), 👎 (dismiss for 30 days) and "Explain this".
// Feedback is saved (POST /api/insights/feedback) and changes how future suggestions are ranked.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Button, Chip } from "@/components/ui/primitives";
import { ExplainButton } from "./Explain";

export type Suggestion = { key: string; kind: string; title: string; detail: string; impactText: string; urgency: number; link: string | null; linkLabel: string | null };

const URGENCY: Record<number, { label: string; tone: "red" | "amber" | "blue" }> = { 3: { label: "Do this first", tone: "red" }, 2: { label: "Worth doing", tone: "amber" }, 1: { label: "When you can", tone: "blue" } };

export function Suggestions({ items }: { items: Suggestion[] }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function respond(s: Suggestion, response: "ACCEPTED" | "DISMISSED" | "QUESTIONED") {
    setError("");
    try {
      await api("/api/insights/feedback", { body: { key: s.key, response } });
      if (response === "ACCEPTED" && s.link) router.push(s.link);
      if (response === "DISMISSED") router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!items.length) return <p className="mt-3 text-sm text-secondary">No suggestions right now — your plan is on track.</p>;
  return (
    <>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {items.map((s) => (
          <div key={s.key} className="flex flex-col rounded-inner bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <Chip tone={URGENCY[s.urgency].tone} dot>{URGENCY[s.urgency].label}</Chip>
              <span className="text-xs text-secondary">Impact {s.impactText}</span>
            </div>
            <p className="mt-3 text-[15px] font-semibold leading-snug">{s.title}</p>
            <p className="mt-1.5 text-[13px] leading-5 text-nav simple:hidden">{s.detail}</p>
            {/* mt-auto keeps the buttons on one line across the row of cards */}
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
              <Button size="sm" variant="primary" icon="thumbs-up" onClick={() => respond(s, "ACCEPTED")}>{s.linkLabel ?? "Do it"}</Button>
              <button onClick={() => respond(s, "DISMISSED")} className="grid size-9 place-items-center rounded-[12px] border border-line hover:bg-card" aria-label="Not for me" title="Not for me (hidden for 30 days)">
                <Icon name="thumbs-down" size={16} />
              </button>
              {/* Opening the explanation also counts as "questioned" feedback for the ranking. */}
              <ExplainButton subject="suggestion" itemKey={s.key} onOpen={() => respond(s, "QUESTIONED")} className="ml-auto" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
