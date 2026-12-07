// Request validation for the community forum APIs (zod).
import { z } from "zod";
import { BOARDS } from "./rules";

export const forumQuerySchema = z.object({
  board: z.enum(BOARDS).optional(),
  q: z.string().trim().max(60).optional(), // search in the title and the question
});

export const postSchema = z.object({
  board: z.enum(BOARDS),
  title: z.string().trim().min(10, "Write the question in at least 10 characters").max(140),
  body: z.string().trim().min(10).max(2000),
  anonymous: z.boolean().default(true), // anonymous by default — finances are personal
});

export const replySchema = z.object({ body: z.string().trim().min(2).max(2000) });

export const voteSchema = z.object({ targetId: z.string().min(1) }); // a post's or a reply's id

export const reportSchema = z.object({ reason: z.string().trim().min(5, "Tell the admins what is wrong").max(300) });

export const resolveReportSchema = z.object({ action: z.enum(["HIDE", "DISMISS"]) });
