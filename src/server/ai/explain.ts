// "Explain this" (shared Insights Engine, Layer 4). Flow for one dashboard item:
//   1. the engine builds the masked facts and the 6-month history analysis (all figures from rules);
//   2. a saved explanation for exactly these facts is reused (same facts → same text, no new Claude call);
//   3. in live mode Claude rewords the facts; its text is shown only if every ৳ amount and % it uses is in the facts;
//   4. otherwise — offline mode, an error, a refusal or an invented figure — the rule-based explanation is shown.
import { createHash } from "node:crypto";
import { now } from "@/server/core/time";
import { composeOffline, unknownFigures, type Explanation, type Facts } from "@/server/engine/insights/explain-rules";
import { explainFacts, type ExplainSubject } from "@/server/engine/insights/service";
import { prisma } from "@/server/infra/db";
import { claudeMode, writeExplanation } from "./claude";

type Source = "claude" | "rules";

function dto(subject: ExplainSubject, key: string, facts: Facts, text: Explanation, source: Source, note: string | null) {
  return {
    subject, key, label: "Educational", title: facts.topic, ...text, source,
    sourceLabel: source === "claude" ? "Explained by Claude from LifeLedger's numbers" : "Offline explanation from your history (rule-based)",
    note,
    history: facts.history.map((h) => ({ name: h.name, months: h.months })),
  };
}

export async function explain(userId: string, subject: ExplainSubject, key: string) {
  const facts = await explainFacts(userId, subject, key);
  const factsHash = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  const subjectKey = `${subject}:${key}`;
  const offline = composeOffline(facts);
  const mode = claudeMode();

  // Reuse a saved Claude text for the same facts (a saved offline text is reused only while offline).
  const saved = await prisma.explanation.findUnique({ where: { userId_subjectKey_factsHash: { userId, subjectKey, factsHash } } });
  if (saved && (saved.source === "claude" || mode === "mock")) return dto(subject, key, facts, saved.text as Explanation, saved.source as Source, null);

  let text = offline;
  let source: Source = "rules";
  let note: string | null = null;
  if (mode === "live") {
    try {
      const written = await writeExplanation(facts);
      const unknown = unknownFigures(written, facts);
      if (unknown.length === 0) {
        text = written;
        source = "claude";
      } else {
        note = `Claude's wording used figures that are not in your data (${unknown.join(", ")}), so the offline explanation is shown.`;
      }
    } catch (err) {
      console.error("Claude explanation failed, using the offline one", err);
      note = "Claude could not be reached, so the offline explanation is shown.";
    }
  }
  await prisma.explanation.upsert({
    where: { userId_subjectKey_factsHash: { userId, subjectKey, factsHash } },
    create: { userId, subjectKey, factsHash, source, text, createdAt: now() },
    update: { source, text, createdAt: now() },
  });
  return dto(subject, key, facts, text, source, note);
}
