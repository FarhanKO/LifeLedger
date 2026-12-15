// Gemini adapter (Layer 4). AI_MODE=live calls Google's Gemini REST API (generateContent) with GEMINI_API_KEY;
// anything else uses the mock twin in ./assistant.ts, so the app works fully offline and with AI off.

export const aiMode = () => (process.env.AI_MODE === "live" && process.env.GEMINI_API_KEY ? "live" : "mock");

export type Turn = { role: "user" | "model"; text: string };

/** One Gemini call: a system instruction, the conversation so far, and a short, low-temperature answer. */
export async function generate(system: string, turns: Turn[]): Promise<string> {
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000), // never let a stalled upstream hang the request
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: { temperature: 0.3, maxOutputTokens: 700 },
    }),
  });
  const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${body.error?.message ?? "request failed"}`);
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new Error("Gemini returned no text");
  return text;
}

/** One Gemini call that must answer with JSON (used by quick entry to propose drafts). The caller validates it. */
export async function generateJson(system: string, text: string): Promise<unknown> {
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 600, responseMimeType: "application/json" },
    }),
  });
  const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${body.error?.message ?? "request failed"}`);
  return JSON.parse(body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || "{}");
}
