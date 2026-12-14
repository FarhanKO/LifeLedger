import { describe, expect, it } from "vitest";
import { guard } from "./assistant";

// Voice input sends Bangla questions straight to the guardrail, so Bangla money words must count as on-topic.
describe("assistant guardrail", () => {
  it("accepts English and Bangla money questions", () => {
    expect(guard("How much can I spend this week?")).toBeNull();
    expect(guard("এই মাসে আমার খরচ কত?")).toBeNull();
    expect(guard("আমার লোনের কিস্তি কবে?")).toBeNull();
    // য় written as one letter (U+09DF) or as য + nukta: both spellings match.
    expect(guard("আমার আয় কত?")).toBeNull();
    expect(guard("আমার আয় কত?")).toBeNull();
  });

  it("still turns away questions that are not about money", () => {
    expect(guard("আজকের আবহাওয়া কেমন?")?.kind).toBe("OFF_TOPIC");
    expect(guard("Tell me a joke")?.kind).toBe("OFF_TOPIC");
    expect(guard("আজ কী করব?")?.kind).toBe("OFF_TOPIC"); // "করব" is a verb, not "কর" (tax)
  });
});
