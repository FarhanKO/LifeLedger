// Member 4 · Shifat — Community Forum: boards, anonymous posts, verified-counsellor answers,
// upvotes, the poster's accepted answer, search, and reports for admin review.
import { ApiError, notFound } from "@/server/core/http";
import type { TokenUser } from "@/server/core/token";
import { now } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import { ago, authorLabel, rankReplies, type Board } from "./rules";

/** Is this login an admin-approved counsellor? Their answers carry the "Verified Counsellor" badge. */
async function verifiedCounsellor(userId: string) {
  return prisma.counsellor.findFirst({ where: { userId, status: "APPROVED" } });
}

/** Posts on a board (hidden ones removed), newest first, with the best answer as a preview. */
export async function posts(userId: string, f: { board?: Board; q?: string }) {
  const rows = await prisma.forumPost.findMany({
    where: {
      hidden: false,
      board: f.board,
      OR: f.q ? [{ title: { contains: f.q, mode: "insensitive" } }, { body: { contains: f.q, mode: "insensitive" } }] : undefined,
    },
    include: { user: { select: { name: true } }, replies: true },
    orderBy: { createdAt: "desc" },
  });
  const votes = await myVotes(userId, rows.map((p) => p.id));
  return rows.map((p) => {
    const top = rankReplies(p.replies)[0];
    return {
      id: p.id, board: p.board, title: p.title, excerpt: p.body.slice(0, 160),
      author: authorLabel(p.anonymous, p.user?.name), anonymous: p.anonymous, mine: p.userId === userId,
      upvotes: p.upvotes, voted: votes.has(p.id), replyCount: p.replies.length, when: ago(p.createdAt, now()),
      topReply: top ? { author: top.authorName, verified: top.verified, accepted: top.accepted } : null,
    };
  });
}

async function myVotes(userId: string, targetIds: string[]) {
  const rows = await prisma.forumVote.findMany({ where: { userId, targetId: { in: targetIds } }, select: { targetId: true } });
  return new Set(rows.map((v) => v.targetId));
}

/** One post with all replies; verified replies link to the counsellor's profile for booking. */
export async function post(userId: string, id: string) {
  const p = await prisma.forumPost.findUnique({ where: { id }, include: { user: { select: { name: true } }, replies: { include: { user: { include: { counsellor: true } } } } } });
  if (!p || p.hidden) throw notFound("Post");
  const votes = await myVotes(userId, [p.id, ...p.replies.map((r) => r.id)]);
  const reported = await prisma.forumReport.findUnique({ where: { postId_userId: { postId: id, userId } } });
  return {
    id: p.id, board: p.board, title: p.title, body: p.body,
    author: authorLabel(p.anonymous, p.user?.name), anonymous: p.anonymous, mine: p.userId === userId,
    upvotes: p.upvotes, voted: votes.has(p.id), when: ago(p.createdAt, now()), reported: Boolean(reported),
    replies: rankReplies(p.replies).map((r) => ({
      id: r.id, author: r.authorName, verified: r.verified, accepted: r.accepted, body: r.body,
      upvotes: r.upvotes, voted: votes.has(r.id), mine: r.userId === userId, when: ago(r.createdAt, now()),
      counsellorId: r.verified ? (r.user?.counsellor?.id ?? null) : null,
    })),
  };
}

export async function createPost(userId: string, input: { board: Board; title: string; body: string; anonymous: boolean }) {
  const p = await prisma.forumPost.create({ data: { userId, ...input } });
  return { id: p.id, board: p.board, title: p.title };
}

/** Members and counsellors reply; an approved counsellor's reply is marked verified. */
export async function reply(user: TokenUser, postId: string, body: string) {
  const p = await prisma.forumPost.findUnique({ where: { id: postId } });
  if (!p || p.hidden) throw notFound("Post");
  const counsellor = user.role === "COUNSELLOR" ? await verifiedCounsellor(user.id) : null;
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const r = await prisma.forumReply.create({
    data: { postId, userId: user.id, authorName: counsellor?.name ?? authorLabel(false, me.name), verified: Boolean(counsellor), body },
  });
  return { id: r.id, author: r.authorName, verified: r.verified };
}

/** Toggle my upvote on a post or a reply (one vote per person; not on your own writing). */
export async function vote(userId: string, targetId: string) {
  const post = await prisma.forumPost.findUnique({ where: { id: targetId } });
  const reply = post ? null : await prisma.forumReply.findUnique({ where: { id: targetId } });
  if (!post && !reply) throw notFound("Post or reply");
  if ((post?.userId ?? reply?.userId) === userId) throw new ApiError(409, "You can't upvote your own post or reply");
  const existing = await prisma.forumVote.findUnique({ where: { userId_targetId: { userId, targetId } } });
  const step = existing ? -1 : 1;
  const [, updated] = await prisma.$transaction([
    existing ? prisma.forumVote.delete({ where: { id: existing.id } }) : prisma.forumVote.create({ data: { userId, targetId } }),
    post
      ? prisma.forumPost.update({ where: { id: targetId }, data: { upvotes: { increment: step } } })
      : prisma.forumReply.update({ where: { id: targetId }, data: { upvotes: { increment: step } } }),
  ]);
  return { targetId, voted: !existing, upvotes: updated.upvotes };
}

/** Only the poster marks the most helpful answer (one per post; tapping it again unmarks it). */
export async function accept(userId: string, replyId: string) {
  const r = await prisma.forumReply.findUnique({ where: { id: replyId }, include: { post: true } });
  if (!r) throw notFound("Reply");
  if (r.post.userId !== userId) throw new ApiError(403, "Only the person who asked can mark the most helpful answer");
  await prisma.$transaction([
    prisma.forumReply.updateMany({ where: { postId: r.postId }, data: { accepted: false } }),
    prisma.forumReply.update({ where: { id: replyId }, data: { accepted: !r.accepted } }),
  ]);
  return { replyId, accepted: !r.accepted };
}

/** Report a post for admin review (once per person). */
export async function report(userId: string, postId: string, reason: string) {
  const p = await prisma.forumPost.findUnique({ where: { id: postId } });
  if (!p || p.hidden) throw notFound("Post");
  if (await prisma.forumReport.findUnique({ where: { postId_userId: { postId, userId } } })) throw new ApiError(409, "You already reported this post");
  const r = await prisma.forumReport.create({ data: { postId, userId, reason } });
  return { id: r.id, status: r.status, message: "Thanks — an admin will review this post." };
}

// ── Admin review ──

export async function reports() {
  const rows = await prisma.forumReport.findMany({
    include: { post: { select: { id: true, title: true, board: true, hidden: true } }, user: { select: { name: true } } },
    orderBy: [{ status: "desc" }, { createdAt: "desc" }], // OPEN before HIDDEN/DISMISSED
  });
  return rows.map((r) => ({ id: r.id, reason: r.reason, status: r.status, reporter: r.user.name, when: ago(r.createdAt, now()), post: r.post }));
}

/** HIDE removes the post from the forum (and closes all its reports); DISMISS keeps it. */
export async function resolveReport(id: string, action: "HIDE" | "DISMISS") {
  const r = await prisma.forumReport.findUnique({ where: { id } });
  if (!r) throw notFound("Report");
  if (r.status !== "OPEN") throw new ApiError(409, "This report is already resolved");
  if (action === "DISMISS") {
    await prisma.forumReport.update({ where: { id }, data: { status: "DISMISSED", resolvedAt: now() } });
  } else {
    await prisma.$transaction([
      prisma.forumPost.update({ where: { id: r.postId }, data: { hidden: true } }),
      prisma.forumReport.updateMany({ where: { postId: r.postId, status: "OPEN" }, data: { status: "HIDDEN", resolvedAt: now() } }),
    ]);
  }
  return { id, status: action === "HIDE" ? "HIDDEN" : "DISMISSED" };
}
