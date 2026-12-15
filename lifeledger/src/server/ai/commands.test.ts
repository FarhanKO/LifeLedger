import { beforeEach, describe, expect, it, vi } from "vitest";

// Gemini and the database are replaced: these tests check only how propose() decides between the rules and the AI,
// and that the AI's drafts are checked (schema + grounding) before they become proposals.
const gemini = vi.hoisted(() => ({ mode: "live", reply: {} as unknown }));
vi.mock("./gemini", () => ({ aiMode: () => gemini.mode, generateJson: async () => gemini.reply }));
vi.mock("@/server/engine/commands/service", () => ({
  names: async () => ({ goals: [], bills: [] }),
  propose: async (_userId: string, drafts: unknown[], source: string, note?: string) => ({ source, drafts, note, proposals: drafts, problems: [], wallets: [], categories: [] }),
}));
vi.mock("@/server/core/time", () => ({ today: () => new Date("2026-11-09T00:00:00Z"), ymd: () => "2026-11-09" }));

const { propose } = await import("./commands");
type Result = { source: string; drafts: { kind: string; amount?: number }[]; note?: string; examples?: string[] };
const ask = async (text: string) => (await propose("u1", text)) as unknown as Result | null;

describe("Quick entry: rules first, then the AI may propose", () => {
  beforeEach(() => { gemini.mode = "live"; gemini.reply = { actions: [] }; });

  it("uses a sure reading from the rules without asking the AI", async () => {
    gemini.reply = { actions: [{ kind: "INCOME", amount: 50, what: "Wrong" }] };
    expect(await ask("rickshaw 50")).toMatchObject({ source: "rules", drafts: [{ kind: "EXPENSE", amount: 50 }] });
  });

  it("asks the AI when the rules only guess, and uses its proposal", async () => {
    gemini.reply = { actions: [{ kind: "INCOME", amount: 500, what: "Eid salami", category: "Other income" }] };
    expect(await ask("Mom gave me 500 for eid salami")).toMatchObject({ source: "ai", drafts: [{ kind: "INCOME", amount: 500 }] });
  });

  it("drops an AI amount the user never said, and falls back to the rules' guess", async () => {
    gemini.reply = { actions: [{ kind: "EXPENSE", amount: 5000, what: "Thing" }] };
    expect(await ask("spent 300 on the thing")).toMatchObject({ source: "rules", drafts: [{ amount: 300 }] });
  });

  it("drops an AI reply that doesn't fit the schema", async () => {
    gemini.reply = { actions: [{ kind: "DELETE_EVERYTHING" }] };
    expect((await ask("received five thousand from a client"))?.examples).toBeDefined();
  });

  it("marks amounts the AI read from words, when the user wrote no digits", async () => {
    gemini.reply = { actions: [{ kind: "INCOME", amount: 5000, what: "Client" }] };
    expect(await ask("received five thousand from a client")).toMatchObject({ source: "ai", note: "The AI read the amount from your words — check it." });
  });

  it("stays offline when the AI is off, and leaves questions to the assistant", async () => {
    gemini.mode = "mock";
    expect(await ask("spent 300 on the thing")).toMatchObject({ source: "rules" });
    expect(await ask("how much did I spend this month?")).toBeNull();
  });
});
