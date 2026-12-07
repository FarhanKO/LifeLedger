// Shapes returned by the forum APIs (see modules/forum/service.ts).
export const BOARDS = ["Budgeting", "Debt", "Eid planning", "Freelancing", "Investing"];

export type PostSummary = {
  id: string; board: string; title: string; excerpt: string; author: string; anonymous: boolean; mine: boolean;
  upvotes: number; voted: boolean; replyCount: number; when: string;
  topReply: { author: string; verified: boolean; accepted: boolean } | null;
};

export type Reply = { id: string; author: string; verified: boolean; accepted: boolean; body: string; upvotes: number; voted: boolean; mine: boolean; when: string; counsellorId: string | null };

export type Thread = {
  id: string; board: string; title: string; body: string; author: string; anonymous: boolean; mine: boolean;
  upvotes: number; voted: boolean; when: string; reported: boolean; replies: Reply[];
};
