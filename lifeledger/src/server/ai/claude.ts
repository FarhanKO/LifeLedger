// Claude adapter (Layer 4) — the explanation layer of the Insights Engine. CLAUDE_MODE=live sends the masked,
// already-computed facts to Claude and gets back plain-language text as schema-checked JSON. Anything else
// (or no ANTHROPIC_API_KEY) means mock: the rule-based explanation is used and nothing leaves the server.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Explanation, Facts } from "@/server/engine/insights/explain-rules";

export const claudeMode = () => (process.env.CLAUDE_MODE === "live" && process.env.ANTHROPIC_API_KEY ? "live" : "mock");

/** The only shape Claude may answer with (the SDK checks it against this schema). */
const ExplanationSchema = z.object({
  summary: z.string().describe("One or two sentences: what this result means for the user."),
  points: z.array(z.string()).describe("Two to four short sentences explaining why, using the history."),
  nextStep: z.string().describe("One sentence: the next small action in LifeLedger."),
});

const SYSTEM = `You explain one result from LifeLedger, a personal-finance app for people in Bangladesh.
You receive FACTS as JSON. Every figure in them was calculated by the app's own rules.
- Use only figures that appear in FACTS, copied exactly as written (for example "৳15,380" or "43%"). Never calculate, round, convert or invent a number.
- Write plain, warm English for a non-expert, in short sentences. Mention the history (averages, trend, this month) where it helps.
- This is educational information, not personal financial advice. Do not recommend specific banks, stocks or funds.
- Summary: at most two sentences. Points: two to four sentences. Next step: one sentence based on "nextStep".`;

let client: Anthropic | null = null;

/** Asks Claude to reword the facts. Throws on any failure (the caller falls back to the rule-based text). */
export async function writeExplanation(facts: Facts): Promise<Explanation> {
  // A short timeout and one retry: if Claude is slow the user gets the offline explanation instead of waiting.
  client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const res = await client.beta.messages.parse({
    model: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
    max_tokens: 16000,
    // If the model declines, the API retries the same request on a suitable fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ExplanationSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `FACTS:\n${JSON.stringify(facts, null, 2)}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude declined to explain this");
  if (!res.parsed_output) throw new Error(`Claude returned no usable JSON (${res.stop_reason})`);
  return res.parsed_output;
}
