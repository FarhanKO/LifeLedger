"use client";
// "Was this helpful?" under an article. Saves through POST /api/help/articles/:slug/vote; a "No" also
// offers to contact support, since the guide did not solve it.
import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/primitives";

export function HelpfulVote({ slug, initial, canContact }: { slug: string; initial: boolean | null; canContact: boolean }) {
  const [vote, setVote] = useState(initial);
  const [error, setError] = useState("");

  async function choose(helpful: boolean) {
    const before = vote;
    setVote(helpful); // show it at once; put it back if saving fails
    setError("");
    try {
      await api(`/api/help/articles/${slug}/vote`, { body: { helpful } });
    } catch (e) {
      setVote(before);
      setError((e as Error).message);
    }
  }

  const option = (helpful: boolean, icon: string, label: string) => (
    <button
      onClick={() => choose(helpful)}
      aria-pressed={vote === helpful}
      className={cx("inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors", vote === helpful ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-card")}
    >
      <Icon name={icon} size={16} />{label}
    </button>
  );

  return (
    <div className="rounded-[20px] bg-card p-5">
      <p className="text-[15px] font-semibold">Was this article helpful?</p>
      <div className="mt-3 flex gap-2">{option(true, "thumbs-up", "Yes")}{option(false, "thumbs-down", "No")}</div>
      <p aria-live="polite" className="mt-3 text-[13px] text-nav">
        {vote === true && "Thanks — that tells us which guides work."}
        {vote === false && (canContact
          ? <>Sorry it did not help. <Link href="/support?new=1" className="font-semibold text-blue hover:underline">Ask the support team</Link> and a person will answer.</>
          : "Thanks — this article is marked for a rewrite.")}
      </p>
      {error && <p className="mt-2 text-sm text-red">{error}</p>}
    </div>
  );
}
