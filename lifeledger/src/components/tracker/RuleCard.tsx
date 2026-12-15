"use client";
// "New rule learned" card: Keep rule → PATCH /api/category-rules/:id, Undo → DELETE, All rules → list.
// Closed it shows the title and the three buttons; a click or pointing at it shows what the rule does.
import { useState } from "react";
import { api } from "@/components/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { ExpandCard, ExpandChevron, WhenOpen } from "@/components/ui/ExpandCard";
import { BUCKET_TONE, Button, Chip } from "@/components/ui/primitives";
import { bucketLabel, type Rule } from "./types";

const STATUS_TONE = { PENDING: "neutral", LEARNED: "blue", KEPT: "green" } as const;

export function RuleCard({ rule, allRules, onChanged }: { rule: Rule; allRules: Rule[]; onChanged: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  const name = rule.keyword.charAt(0).toUpperCase() + rule.keyword.slice(1);
  const times = rule.hits === 2 ? "twice" : `${rule.hits} times`;

  async function run(method: "PATCH" | "DELETE", id = rule.id) {
    try {
      await api(`/api/category-rules/${id}`, { method, body: method === "PATCH" ? { status: "KEPT" } : undefined });
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <ExpandCard hero hover>
      <div className="flex items-center gap-3 text-[15px] font-semibold">
        <span className="grid size-8 place-items-center rounded-[10px] bg-white text-blue"><Icon name="zap" size={16} /></span>
        <span className="flex-1">New rule learned</span>
        <ExpandChevron label="what the rule does" />
      </div>
      <WhenOpen>
        <p className="pt-3 text-[13px] leading-5 text-nav">
          You tagged &ldquo;{name}&rdquo; as {rule.category.name} {times}. Future {name} entries go to {rule.category.name}
          {rule.bucket ? ` · ${bucketLabel(rule.bucket)}` : ""} automatically.
        </p>
      </WhenOpen>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={() => run("PATCH")}>Keep rule</Button>
        <Button size="sm" onClick={() => run("DELETE")}>Undo</Button>
        <Button size="sm" onClick={() => setShowAll(true)}>All rules</Button>
      </div>
      {error && <p className="mt-2 text-xs text-red">{error}</p>}

      {showAll && (
        <Modal title="Learned rules" onClose={() => setShowAll(false)}>
          <div className="divide-y divide-line">
            {allRules.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">&ldquo;{r.keyword}&rdquo; → {r.category.name}</p>
                  <p className="text-xs text-secondary">Tagged {r.hits}× {r.bucket && <>· <Chip tone={BUCKET_TONE[r.bucket]} className="!h-5">{bucketLabel(r.bucket)}</Chip></>}</p>
                </div>
                <Chip tone={STATUS_TONE[r.status]}>{r.status.toLowerCase()}</Chip>
                <button onClick={() => run("DELETE", r.id)} className="grid size-8 place-items-center rounded-full text-secondary hover:bg-red-bg hover:text-red" aria-label={`Delete rule ${r.keyword}`}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
            ))}
            {allRules.length === 0 && <p className="py-6 text-center text-sm text-secondary">No rules yet — tag a merchant twice and LifeLedger learns it.</p>}
          </div>
        </Modal>
      )}
    </ExpandCard>
  );
}
