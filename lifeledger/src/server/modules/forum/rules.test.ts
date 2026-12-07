import { describe, expect, it } from "vitest";
import { ago, authorLabel, rankReplies } from "./rules";

describe("community forum", () => {
  it("hides the name on anonymous posts and shows only a first name otherwise", () => {
    expect(authorLabel(true, "Rafi Ahmed")).toBe("Posted anonymously");
    expect(authorLabel(false, "Rafi Ahmed")).toBe("Rafi");
    expect(authorLabel(false, null)).toBe("Posted anonymously");
  });
  it("puts the accepted answer first, then the most upvoted", () => {
    const at = (d: number) => new Date(Date.UTC(2026, 10, d));
    const replies = [
      { id: "a", accepted: false, verified: false, upvotes: 4, createdAt: at(4) },
      { id: "b", accepted: true, verified: true, upvotes: 1, createdAt: at(5) },
      { id: "c", accepted: false, verified: true, upvotes: 4, createdAt: at(6) },
      { id: "d", accepted: false, verified: false, upvotes: 9, createdAt: at(7) },
    ];
    expect(rankReplies(replies).map((r) => r.id)).toEqual(["b", "d", "c", "a"]);
  });
  it("shows how long ago something was posted", () => {
    const now = new Date("2026-11-09T04:00:00Z");
    expect(ago(new Date("2026-11-09T03:59:30Z"), now)).toBe("just now");
    expect(ago(new Date("2026-11-09T03:15:00Z"), now)).toBe("45 min ago");
    expect(ago(new Date("2026-11-08T22:00:00Z"), now)).toBe("6 h ago");
    expect(ago(new Date("2026-11-06T04:00:00Z"), now)).toBe("3 days ago");
    expect(ago(new Date("2026-10-20T04:00:00Z"), now)).toBe("20 Oct");
  });
});
