// Community forum rules (Member 4 · Shifat). Pure functions, unit-tested.

/** Topic boards from the requirement. */
export const BOARDS = ["Budgeting", "Debt", "Eid planning", "Freelancing", "Investing"] as const;
export type Board = (typeof BOARDS)[number];

/** Finances are personal: an anonymous post never shows the poster's name. */
export function authorLabel(anonymous: boolean, name: string | null | undefined): string {
  if (anonymous || !name) return "Posted anonymously";
  return name.split(/\s+/)[0]!; // first name only
}

type RankedReply = { accepted: boolean; verified: boolean; upvotes: number; createdAt: Date };

/** Reply order: the poster's accepted answer first, then most upvoted, then verified counsellors, then oldest. */
export function rankReplies<T extends RankedReply>(replies: T[]): T[] {
  return [...replies].sort(
    (a, b) =>
      Number(b.accepted) - Number(a.accepted) ||
      b.upvotes - a.upvotes ||
      Number(b.verified) - Number(a.verified) ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function ago(at: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }).format(at);
}
