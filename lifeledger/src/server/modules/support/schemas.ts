// Request validation for the Help Center and support-ticket APIs (zod).
import { z } from "zod";
import { CATEGORY_KEYS, TOPICS } from "./rules";

export const helpQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  topic: z.enum(TOPICS).optional(),
});

export const suggestQuerySchema = z.object({ q: z.string().trim().max(300).default("") });

export const voteSchema = z.object({ helpful: z.boolean() });

const slug = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case words joined by dashes, e.g. import-a-statement").max(80);

/** An internal link only ("/bills"), so an article can never send people to another site. */
const internalPath = z.string().trim().regex(/^\/[a-z0-9\-/]*$/, "Use an app page such as /bills").max(80);

// The fields of an article, without defaults (so an edit only changes what it sends).
const articleFields = {
  slug,
  topic: z.enum(TOPICS),
  title: z.string().trim().min(5).max(100),
  summary: z.string().trim().min(10).max(200),
  body: z.string().trim().min(20).max(8000),
  keywords: z.array(z.string().trim().toLowerCase().min(2).max(30)).max(15),
  audience: z.enum(["ALL", "USER", "COUNSELLOR"]),
  linkHref: internalPath.nullable(),
  sortOrder: z.number().int().min(0).max(999),
  published: z.boolean(),
};

/** A new article: the optional fields get sensible defaults. */
export const articleSchema = z.object({
  ...articleFields,
  keywords: articleFields.keywords.default([]),
  audience: articleFields.audience.default("ALL"),
  linkHref: articleFields.linkHref.default(null),
  sortOrder: articleFields.sortOrder.default(0),
  published: articleFields.published.default(true),
});

/** An edit: any subset of the fields, nothing filled in. */
export const articlePatchSchema = z.object(articleFields).partial();

export const ticketSchema = z.object({
  category: z.enum(CATEGORY_KEYS),
  subject: z.string().trim().min(5, "Give it a short title (5+ characters)").max(100),
  message: z.string().trim().min(20, "Tell us a little more (20+ characters) so we can help the first time").max(4000),
});

export const messageSchema = z.object({ body: z.string().trim().min(2).max(4000) });

export const statusSchema = z.object({ action: z.enum(["close", "reopen"]) });

export const adminTicketQuerySchema = z.object({ status: z.enum(["OPEN", "ANSWERED", "CLOSED"]).optional() });

export type ArticleInput = z.infer<typeof articleSchema>;
export type TicketInput = z.infer<typeof ticketSchema>;
