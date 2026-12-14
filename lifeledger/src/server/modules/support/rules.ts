// Help & support rules (shared common workflow). Pure functions, unit-tested.

/** Help Center topics, in the order the Help Center shows them. */
export const TOPICS = [
  "Getting started",
  "Tracking money",
  "Bills & calendar",
  "Debts & IOUs",
  "Plans & safety",
  "Counsellors & sessions",
  "Account & privacy",
] as const;
export type Topic = (typeof TOPICS)[number];

/** What a support request is about. The label is what people see in the form. */
export const CATEGORIES = {
  ACCOUNT: "Account & sign-in",
  PAYMENTS: "Payments & sessions",
  DATA: "My data & privacy",
  BUG: "Something isn't working",
  NUMBERS: "A number looks wrong",
  FEEDBACK: "Idea or feedback",
  OTHER: "Something else",
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as [Category, ...Category[]];

// ── Article search ──

const STOP_WORDS = new Set(
  "a an and are as at be by can do does for from how i in is it my of on or the to was what when where why with you your me i'm im not no".split(" "),
);

/** Lower-case words worth searching for ("How do I import my bKash statement?" → ["import", "bkash", "statement"]). */
export function searchWords(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return [...new Set(words.filter((w) => w.length > 1 && !STOP_WORDS.has(w)))];
}

export type SearchableArticle = { title: string; summary: string; body: string; keywords: string[] };

/**
 * How well an article matches the words: a title hit counts 3, a keyword 3, the summary 2, the body 1.
 * A word also matches the start of a longer word ("import" finds "imported"), so plurals and tenses still match.
 */
export function articleScore(article: SearchableArticle, words: string[]): number {
  const has = (text: string, w: string) => new RegExp(`\\b${w}`, "i").test(text);
  let score = 0;
  for (const w of words) {
    if (has(article.title, w)) score += 3;
    if (article.keywords.some((k) => k.toLowerCase().startsWith(w))) score += 3;
    if (has(article.summary, w)) score += 2;
    if (has(article.body, w)) score += 1;
  }
  return score;
}

/** Articles that match the text, best first (ties keep their Help Center order). Nothing matches → []. */
export function rankArticles<T extends SearchableArticle>(articles: T[], text: string, limit = Infinity): T[] {
  const words = searchWords(text);
  if (words.length === 0) return [];
  return articles
    .map((a, i) => ({ a, i, score: articleScore(a, words) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .slice(0, limit)
    .map((x) => x.a);
}

// ── Tickets ──

/** Words that mean money or an account may be at risk: such a ticket is answered first. */
const URGENT_WORDS = ["charged twice", "double charge", "deducted", "paid twice", "money taken", "hacked", "fraud", "scam", "stolen", "someone else", "locked out", "can't log in", "cannot log in", "not my"];

/** HIGH for privacy requests and anything mentioning money taken or an account at risk; NORMAL otherwise. */
export function ticketPriority(category: Category, text: string): "HIGH" | "NORMAL" {
  if (category === "DATA") return "HIGH";
  const lower = text.toLowerCase().replace(/’/g, "'");
  return URGENT_WORDS.some((w) => lower.includes(w)) ? "HIGH" : "NORMAL";
}

/** Support replies within this many support hours. */
export const RESPONSE_HOURS = { HIGH: 4, NORMAL: 8 } as const;

const HOUR = 3_600_000;
const DHAKA_OFFSET = 6 * HOUR; // Bangladesh is UTC+6 all year (no daylight saving)
const OPEN_HOUR = 9;
const CLOSE_HOUR = 17;

/**
 * Adds support hours: Sunday–Thursday, 9:00–17:00 Dhaka time (the Bangladeshi work week; Friday and
 * Saturday are the weekend). Public holidays are not counted. Example: a NORMAL ticket (8 h) opened on
 * Thursday at 16:00 uses 1 h on Thursday and 7 h on Sunday → due Sunday 16:00.
 */
export function addSupportHours(from: Date, hours: number): Date {
  let t = from.getTime() + DHAKA_OFFSET; // Dhaka wall-clock time, read with the UTC getters
  let left = hours * HOUR;
  for (;;) {
    const d = new Date(t);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const open = dayStart + OPEN_HOUR * HOUR;
    const close = dayStart + CLOSE_HOUR * HOUR;
    const weekend = d.getUTCDay() === 5 || d.getUTCDay() === 6; // Friday, Saturday
    if (weekend || t >= close) {
      t = dayStart + 24 * HOUR + OPEN_HOUR * HOUR; // next day's opening time
      continue;
    }
    if (t < open) t = open;
    if (left <= close - t) return new Date(t + left - DHAKA_OFFSET);
    left -= close - t;
    t = dayStart + 24 * HOUR + OPEN_HOUR * HOUR;
  }
}

export type TicketStatus = "OPEN" | "ANSWERED" | "CLOSED";
export type TicketAction = "user-reply" | "staff-reply" | "close" | "reopen";

/**
 * The ticket's status after an action. OPEN = support's turn, ANSWERED = the person's turn.
 * A reply from the person always hands the ticket back to support (it also reopens a closed one);
 * staff cannot reply to a closed ticket, and only a closed ticket can be reopened.
 */
export function nextStatus(current: TicketStatus, action: TicketAction): TicketStatus | { error: string } {
  switch (action) {
    case "user-reply":
      return "OPEN";
    case "staff-reply":
      return current === "CLOSED" ? { error: "Reopen the ticket before replying" } : "ANSWERED";
    case "close":
      return current === "CLOSED" ? { error: "This ticket is already closed" } : "CLOSED";
    case "reopen":
      return current === "CLOSED" ? "OPEN" : { error: "Only a closed ticket can be reopened" };
  }
}

/** Support owes a reply (OPEN) and the promised time has passed. */
export function isOverdue(status: TicketStatus, responseDueAt: Date, now: Date): boolean {
  return status === "OPEN" && now.getTime() > responseDueAt.getTime();
}

export const ticketRef = (number: number) => `LL-${number}`;

// ── Article text ──

export type ArticleBlock = { kind: "heading" | "paragraph"; text: string } | { kind: "list"; items: string[] };

/** Turns an article body into blocks: "## " → heading, lines starting "- " → one bullet list, else paragraphs. */
export function articleBlocks(body: string): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  for (const chunk of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith("## ")) {
      blocks.push({ kind: "heading", text: lines[0].slice(3) });
      lines.shift();
      if (lines.length === 0) continue;
    }
    if (lines.every((l) => l.startsWith("- "))) blocks.push({ kind: "list", items: lines.map((l) => l.slice(2)) });
    else blocks.push({ kind: "paragraph", text: lines.join(" ") });
  }
  return blocks;
}
