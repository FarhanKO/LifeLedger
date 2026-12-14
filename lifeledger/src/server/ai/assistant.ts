// Member 2 · Nafis — AI Money Assistant (Layer 4).
// The assistant answers questions about the user's own money from a read-only, masked snapshot built by the
// Insights Engine. It never computes new figures and never changes data. Guardrails run before the model:
// off-topic questions are declined, requests for specific stock or fund picks are refused, and personal
// situations are handed to a Verified Counsellor. A daily question limit is set by the admin.
import { ApiError, notFound } from "@/server/core/http";
import { dhakaStart, now, today } from "@/server/core/time";
import { snapshot, type Snapshot } from "@/server/engine/insights/service";
import { prisma } from "@/server/infra/db";
import { aiMode, generate, type Turn } from "./gemini";

const LIMIT_KEY = "assistantDailyLimit";

export const STARTERS = [
  "How much can I safely spend this week?",
  "Am I on track with my emergency fund?",
  "Which debt should I pay off first?",
  "Where did most of my money go this month?",
  "Can I afford my goals?",
];

// ── Guardrails (plain keyword rules, checked before any model call) ──

const MONEY_WORDS = /(money|taka|tk|৳|spend|spent|save|saving|budget|income|salary|bill|debt|loan|emi|interest|goal|fund|emergency|invest|tax|rebate|dps|fdr|sanchay|bkash|nagad|wallet|expense|afford|cash|rent|bonus|remit|lend|borrow|owe|iou|dhar|score|resilien|plan|month|week|payday|price|cost)/i;
// The same idea in Bangla (typed or spoken through voice input). Not "কর" (tax): it is also the everyday verb "করা".
// Bangla letters like য় and ড় have two Unicode spellings, so words and questions are both compared in NFC form.
const BN = (words: string[]) => new RegExp(words.map((w) => w.normalize("NFC")).join("|"));
const BN_MONEY_WORDS = BN([
  "টাকা", "খরচ", "সঞ্চয়", "জমা", "সেভ", "বাজেট", "আয়", "ইনকাম", "বেতন", "স্যালারি", "বিল", "ঋণ", "লোন", "কিস্তি", "সুদ",
  "লক্ষ্য", "গোল", "ফান্ড", "জরুরি", "বিনিয়োগ", "ইনভেস্ট", "ট্যাক্স", "বিকাশ", "নগদ", "ওয়ালেট", "ভাড়া", "বোনাস",
  "রেমিট", "ধার", "দেনা", "পাওনা", "মাস", "সপ্তাহ", "দাম", "হিসাব", "স্কোর", "পরিকল্পনা", "প্ল্যান",
]);
const PICK_WORDS = /(which|what|best|top|recommend|should i buy|suggest).{0,30}(stock|share|crypto|bitcoin|coin|mutual fund|company|ipo)|(buy|sell).{0,20}(stock|share|crypto|bitcoin)/i;
const HANDOFF: { pattern: RegExp; specialization: string }[] = [
  { pattern: /(reschedul|default|can'?t pay|cannot pay|bankrupt|loan shark|recovery agent|restructur)/i, specialization: "Debt & rescheduling" },
  { pattern: /(tax return|file my tax|nbr notice|audit|e-?return|tin)/i, specialization: "Tax & investment" },
  { pattern: /(divorce|inheritance|will |property dispute|dowry|den ?mohor|mohor)/i, specialization: "Family planning" },
];

export type Guard = { kind: "OFF_TOPIC" | "NO_PICKS"; text: string; handoff?: string } | { kind: "HANDOFF"; specialization: string } | null;

export function guard(raw: string): Guard {
  const question = raw.normalize("NFC");
  if (PICK_WORDS.test(question)) {
    return {
      kind: "NO_PICKS",
      text: "I can't recommend specific stocks, crypto or funds to buy. In general: keep 3–8 months of essentials as an emergency fund first, use rebate-eligible savings (DPS, Sanchayapatra) for safe tax savings, and only put money you won't need for 5+ years into shares. A Verified Counsellor can look at your situation and advise you personally.",
      handoff: "Tax & investment",
    };
  }
  if (!MONEY_WORDS.test(question) && !BN_MONEY_WORDS.test(question)) {
    return { kind: "OFF_TOPIC", text: "I can only help with your money in LifeLedger — spending, bills, budget, savings, debts, goals and taxes. Try one of the suggested questions." };
  }
  const h = HANDOFF.find((x) => x.pattern.test(question));
  return h ? { kind: "HANDOFF", specialization: h.specialization } : null;
}

// ── Prompt and mock twin ──

function systemPrompt(s: Snapshot) {
  return [
    "You are LifeLedger's money assistant for a user in Bangladesh. Answer in the user's language (Bangla or English), in under 150 words.",
    "Use ONLY the figures in the snapshot below. Never invent, estimate or calculate new numbers; if a number is not in the snapshot, say you don't have it.",
    "Do not recommend specific stocks, funds or companies. You give general education, not personal financial advice; for personal decisions suggest a Verified Counsellor.",
    "Write amounts with ৳ exactly as they appear in the snapshot.",
    `SNAPSHOT (read-only, masked): ${JSON.stringify(s)}`,
  ].join("\n");
}

/** Offline answer built only from snapshot sentences (used when AI_MODE is not live, or Gemini fails). */
function mockAnswer(raw: string, s: Snapshot): string {
  // Bangla questions (typed or spoken) map to the same topics: each English keyword group has a Bangla twin.
  const q = raw.normalize("NFC");
  const bn = (words: string[]) => BN(words).test(q);
  const has = (re: RegExp, bnWords: string[] = []) => re.test(q) || (bnWords.length > 0 && bn(bnWords));
  if (has(/safe|spend.*(week|today|now)|afford.*(spend|buy)/i, ["খরচ করতে পারি", "কত খরচ করা যাবে"])) return `${s.safeToSpend} This month so far: income ${s.month.income}, spent ${s.month.spent}.`;
  if (has(/emergency|fund|runway|resilien/i, ["জরুরি", "ফান্ড"])) return s.emergencyFund ? `Your emergency fund: ${s.emergencyFund}. Your Resilience Score is ${s.resilience}.` : "Finish your financial assessment and I can tell you about your emergency fund.";
  if (has(/debt|loan|emi|interest|owe|iou|lend/i, ["ঋণ", "লোন", "কিস্তি", "সুদ", "ধার", "দেনা", "পাওনা"])) {
    const d = s.debts.length ? s.debts.join("; ") : "no formal debts";
    return `You have ${d}. Debt-to-income: ${s.debtToIncome}. ${s.iou}. Paying the highest-interest debt first (Avalanche) saves the most interest — the Debt Manager shows exactly how much.`;
  }
  if (has(/goal|afford|save for|laptop|hajj|wedding/i, ["লক্ষ্য", "গোল", "ল্যাপটপ", "বিয়ে", "হজ"])) return s.goals.length ? `Your goals: ${s.goals.join("; ")}.` : "You have no savings goals yet — add one on the Goals page.";
  if (has(/where|went|most|category|spent/i, ["কোথায়", "খরচ"])) return `This month you spent ${s.month.spent} of ${s.month.income} income. Biggest categories: ${s.month.topSpending.join(", ")}.`;
  if (has(/bill|due|payday/i, ["বিল"])) return s.billsNext14Days.length ? `Bills in the next 14 days: ${s.billsNext14Days.join("; ")}.` : "No bills are due in the next 14 days.";
  if (has(/health|doing|overall|score/i, ["স্কোর", "অবস্থা"])) return `Your health indicators: ${s.health.join("; ")}.`;
  return `Here's your month so far: income ${s.month.income}, spent ${s.month.spent}, surplus ${s.month.surplus}. ${s.safeToSpend}`;
}

// ── Threads ──

async function dailyLimit() {
  const row = await prisma.platformSetting.findUnique({ where: { key: LIMIT_KEY } });
  return row ? Number(row.value) : 20;
}

async function usedToday(userId: string) {
  return prisma.chatMessage.count({ where: { role: "user", thread: { userId }, createdAt: { gte: dhakaStart(today()) } } });
}

export async function threads(userId: string) {
  const [rows, used, limit] = await Promise.all([
    prisma.chatThread.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 20, select: { id: true, title: true, updatedAt: true } }),
    usedToday(userId), dailyLimit(),
  ]);
  return { threads: rows, starters: STARTERS, usage: { used, limit, left: Math.max(0, limit - used) }, mode: aiMode() };
}

export async function thread(userId: string, id: string) {
  const t = await prisma.chatThread.findFirst({ where: { id, userId }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!t) throw notFound("Conversation");
  return { id: t.id, title: t.title, messages: t.messages.map((m) => ({ id: m.id, role: m.role, text: m.text, guard: m.guard, handoff: m.handoff, provider: m.provider })) };
}

export async function deleteThread(userId: string, id: string) {
  if (!(await prisma.chatThread.findFirst({ where: { id, userId } }))) throw notFound("Conversation");
  await prisma.chatThread.delete({ where: { id } });
  return { deleted: id };
}

/** Ask a question (in a new or existing thread). Guardrails first, then Gemini (or the mock twin) over the snapshot. */
export async function ask(userId: string, question: string, threadId?: string) {
  const limit = await dailyLimit();
  if ((await usedToday(userId)) >= limit) throw new ApiError(429, `You've used today's ${limit} questions. Ask again tomorrow, or book a Verified Counsellor.`);
  const t = threadId
    ? await prisma.chatThread.findFirst({ where: { id: threadId, userId }, include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } } })
    : await prisma.chatThread.create({ data: { userId, title: question.slice(0, 60), createdAt: now(), updatedAt: now() }, include: { messages: true } });
  if (!t) throw notFound("Conversation");
  await prisma.chatMessage.create({ data: { threadId: t.id, role: "user", text: question, createdAt: now() } });

  const g = guard(question);
  let text: string;
  let provider: string | null = null;
  let handoff: string | null = null;
  if (g && g.kind !== "HANDOFF") {
    text = g.text;
    handoff = g.handoff ?? null;
  } else {
    const s = await snapshot(userId);
    if (aiMode() === "live") {
      try {
        const history: Turn[] = t.messages.map((m) => ({ role: m.role === "user" ? "user" : "model", text: m.text }));
        text = await generate(systemPrompt(s), [...history, { role: "user", text: question }]);
        provider = "gemini";
      } catch (err) {
        console.error("Gemini failed, using the offline answer", err);
        text = mockAnswer(question, s);
        provider = "mock";
      }
    } else {
      text = mockAnswer(question, s);
      provider = "mock";
    }
    if (g?.kind === "HANDOFF") {
      handoff = g.specialization;
      text += ` This is a personal situation — a Verified Counsellor (${g.specialization}) can guide you properly.`;
    }
  }
  const answer = await prisma.chatMessage.create({ data: { threadId: t.id, role: "assistant", text, guard: g && g.kind !== "HANDOFF" ? g.kind : null, handoff, provider, createdAt: now() } });
  await prisma.chatThread.update({ where: { id: t.id }, data: { updatedAt: now() } });
  return { threadId: t.id, answer: { id: answer.id, role: "assistant", text, guard: answer.guard, handoff, provider }, label: "Educational" };
}

// ── Admin ──

export async function settings() {
  return { dailyLimit: await dailyLimit(), mode: aiMode() };
}

export async function setDailyLimit(limit: number) {
  await prisma.platformSetting.upsert({ where: { key: LIMIT_KEY }, create: { key: LIMIT_KEY, value: String(limit) }, update: { value: String(limit) } });
  return settings();
}
