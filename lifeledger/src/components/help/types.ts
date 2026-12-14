// Shapes the Help & support pages receive from modules/support/service.ts (via props or the REST API).

export type ArticleSummary = { slug: string; topic: string; title: string; summary: string };

export type HelpCenterData = {
  q: string;
  topic: string | null;
  topics: { topic: string; count: number }[];
  total: number;
  articles: ArticleSummary[];
};

export type TicketSummary = {
  id: string;
  ref: string;
  subject: string;
  category: string;
  categoryLabel: string;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  priority: "NORMAL" | "HIGH";
  messages: number;
  requester: { name: string; email: string; role: string };
  opened: string;
  lastActivity: string;
  responseDue: string;
  overdue: boolean;
};

export type TicketDetail = TicketSummary & {
  mine: boolean;
  closed: string | null;
  thread: { id: string; fromStaff: boolean; author: string; body: string; at: string }[];
};

/** How each status reads to the person who opened the ticket, and to staff. */
export const STATUS_TEXT = {
  OPEN: { label: "Waiting for support", staff: "Needs a reply", tone: "amber" },
  ANSWERED: { label: "Support replied", staff: "Waiting on the person", tone: "blue" },
  CLOSED: { label: "Closed", staff: "Closed", tone: "neutral" },
} as const;
