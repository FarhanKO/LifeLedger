import { describe, expect, it } from "vitest";
import { addSupportHours, articleBlocks, isOverdue, nextStatus, rankArticles, searchWords, ticketPriority } from "./rules";

// Dhaka time → instant (UTC+6). Mon 9 Nov 2026 is the demo "today".
const dhaka = (d: number, h: number, m = 0) => new Date(Date.UTC(2026, 10, d, h - 6, m));

describe("addSupportHours (Sun–Thu, 9:00–17:00 Dhaka)", () => {
  it("adds hours inside one working day", () => {
    expect(addSupportHours(dhaka(9, 10), 4)).toEqual(dhaka(9, 14)); // Mon 10:00 + 4 h → Mon 14:00
  });

  it("carries the rest to the next working day", () => {
    expect(addSupportHours(dhaka(9, 10), 8)).toEqual(dhaka(10, 10)); // Mon 10:00 + 8 h → Tue 10:00
  });

  it("skips the Friday–Saturday weekend", () => {
    expect(addSupportHours(dhaka(12, 16), 8)).toEqual(dhaka(15, 16)); // Thu 16:00: 1 h Thu + 7 h Sun → Sun 16:00
  });

  it("a ticket opened on the weekend starts counting on Sunday morning", () => {
    expect(addSupportHours(dhaka(13, 11), 4)).toEqual(dhaka(15, 13)); // Fri 11:00 + 4 h → Sun 13:00
  });

  it("a ticket opened at night starts counting at 9:00 next morning", () => {
    expect(addSupportHours(dhaka(9, 22), 4)).toEqual(dhaka(10, 13)); // Mon 22:00 + 4 h → Tue 13:00
    expect(addSupportHours(dhaka(10, 6), 2)).toEqual(dhaka(10, 11)); // Tue 06:00 + 2 h → Tue 11:00
  });

  it("ending exactly at closing time stays on that day", () => {
    expect(addSupportHours(dhaka(9, 9), 8)).toEqual(dhaka(9, 17));
  });
});

describe("ticketPriority", () => {
  it("privacy requests are always HIGH", () => {
    expect(ticketPriority("DATA", "Please delete my account")).toBe("HIGH");
  });

  it("money taken or an account at risk is HIGH", () => {
    expect(ticketPriority("PAYMENTS", "I was charged twice for one session")).toBe("HIGH");
    expect(ticketPriority("ACCOUNT", "I can’t log in and I think I was hacked")).toBe("HIGH");
  });

  it("everything else is NORMAL, including questions about how refunds work", () => {
    expect(ticketPriority("FEEDBACK", "Please add a dark mode")).toBe("NORMAL");
    expect(ticketPriority("PAYMENTS", "How do I cancel my session and get a refund?")).toBe("NORMAL");
  });
});

describe("nextStatus", () => {
  it("a reply from the person hands it to support, even when closed", () => {
    expect(nextStatus("ANSWERED", "user-reply")).toBe("OPEN");
    expect(nextStatus("CLOSED", "user-reply")).toBe("OPEN");
  });

  it("a staff reply waits for the person, but not on a closed ticket", () => {
    expect(nextStatus("OPEN", "staff-reply")).toBe("ANSWERED");
    expect(nextStatus("CLOSED", "staff-reply")).toEqual({ error: "Reopen the ticket before replying" });
  });

  it("close and reopen", () => {
    expect(nextStatus("ANSWERED", "close")).toBe("CLOSED");
    expect(nextStatus("CLOSED", "close")).toHaveProperty("error");
    expect(nextStatus("CLOSED", "reopen")).toBe("OPEN");
    expect(nextStatus("OPEN", "reopen")).toHaveProperty("error");
  });
});

it("isOverdue only when support owes a reply and the time has passed", () => {
  const due = dhaka(9, 14);
  expect(isOverdue("OPEN", due, dhaka(9, 15))).toBe(true);
  expect(isOverdue("OPEN", due, dhaka(9, 13))).toBe(false);
  expect(isOverdue("ANSWERED", due, dhaka(9, 15))).toBe(false);
});

describe("article search", () => {
  const articles = [
    { title: "Add a bill", summary: "Recurring bills and reminders", body: "Rent, internet and EMIs.", keywords: ["rent"] },
    { title: "Import a bank or bKash statement", summary: "Bring in a CSV", body: "Duplicates are found for you.", keywords: ["csv", "bkash"] },
    { title: "Your emergency fund", summary: "How the target is set", body: "Three months of essentials, then more for dependants.", keywords: [] },
  ];

  it("drops filler words", () => {
    expect(searchWords("How do I import my bKash statement?")).toEqual(["import", "bkash", "statement"]);
  });

  it("ranks title and keyword hits above body hits", () => {
    expect(rankArticles(articles, "bkash statement").map((a) => a.title)).toEqual(["Import a bank or bKash statement"]);
    expect(rankArticles(articles, "rent")[0].title).toBe("Add a bill");
  });

  it("a word also finds its longer forms (duplicate → Duplicates)", () => {
    expect(rankArticles(articles, "duplicate")[0].title).toBe("Import a bank or bKash statement");
  });

  it("returns nothing for no real words or no match", () => {
    expect(rankArticles(articles, "how do I")).toEqual([]);
    expect(rankArticles(articles, "zakat")).toEqual([]);
  });
});

describe("articleBlocks", () => {
  it("splits headings, bullet lists and paragraphs", () => {
    const body = "Intro line one\nline two.\n\n## Steps\n- First\n- Second\n\nThe end.";
    expect(articleBlocks(body)).toEqual([
      { kind: "paragraph", text: "Intro line one line two." },
      { kind: "heading", text: "Steps" },
      { kind: "list", items: ["First", "Second"] },
      { kind: "paragraph", text: "The end." },
    ]);
  });
});
