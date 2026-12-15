// Quick entry from the chat (Layer 4), the way Khata Pilot books entries: the offline rules read the message first
// (engine/commands/rules.ts). Only when they can't, and the message looks like an entry, the AI is asked to PROPOSE
// drafts in the same shape. The AI never saves anything: its drafts are schema-checked, any amount the user didn't
// say is dropped (grounding), and every proposal still waits for the user's tap. With AI_MODE off it stays offline.
import { today, ymd } from "@/server/core/time";
import { amountsIn, grounded, isSure, looksLikeEntry, normalize, parseCommand, type Draft } from "@/server/engine/commands/rules";
import { draftsSchema } from "@/server/engine/commands/schemas";
import * as commands from "@/server/engine/commands/service";
import { aiMode, generateJson } from "./gemini";

/** Shown when nothing could be read: examples of what quick entry understands. */
export const EXAMPLES = [
  "rickshaw 50, lunch 120 from bKash",
  "বেতন পেলাম ৫৭৪০০ ব্যাংকে",
  "bkash theke 500 cash e",
  "Arif ke 2000 dhar dilam",
  "new goal laptop 80000 by Dec 2027",
  "paid the DESCO bill",
];

function prompt(names: { goals: string[]; bills: string[] }) {
  return [
    "You turn a Bangladeshi user's message (English, Banglish or Bangla) into money entries for the LifeLedger app.",
    `Today is ${ymd(today())}. Reply with JSON only: {"actions": [...]} — an empty list if the message is not asking to record or change something.`,
    "Each action is one of these (amounts in taka as numbers, dates as YYYY-MM-DD, wallet is CASH | BKASH | NAGAD | BANK and optional):",
    '{"kind":"EXPENSE"|"INCOME","amount":n,"what":"short description","category"?:"…","wallet"?,"date"?}',
    '{"kind":"TRANSFER","amount":n,"from":wallet,"to":wallet,"date"?}',
    '{"kind":"GOAL_NEW","name":"…","amount":n,"by":date,"goalKind":"MARRIAGE"|"EDUCATION"|"TRAVEL"|"HOME"|"HAJJ"|"GADGET"|"OTHER"}',
    '{"kind":"GOAL_ADD","amount":n,"goal":"goal name","wallet"?} · {"kind":"FUND_ADD","amount":n,"wallet"?} (emergency fund)',
    '{"kind":"LEND"|"BORROW","amount":n,"person":"name","due"?:date,"wallet"?} · {"kind":"REPAID_TO_ME"|"I_REPAID","amount":n,"person":"name","wallet"?}',
    '{"kind":"BILL_PAY","bill":"bill name","amount"?:n,"wallet"?} · {"kind":"BILL_NEW","name":"…","amount":n,"dueDay":1-31,"category"?,"wallet"?}',
    '{"kind":"BUDGET_SET","category":"…","amount":n} · {"kind":"EVENT_NEW","name":"…","amount":n,"on":date}',
    "Expense categories: Rent, Groceries, Transport, Utilities, Mobile recharge, Health, Education, Insurance, Family support, Eating out, Clothing, Entertainment, Subscriptions, Shopping, Other.",
    "Income categories: Freelance income, Salary, Business income, Remittance, Festival bonus, Interest & profit, Rental income, Other income.",
    `The user's goals: ${names.goals.join(", ") || "none"}. Their bills: ${names.bills.join(", ") || "none"}.`,
    "Use only amounts written in the message; never calculate or guess one. If something essential is missing, leave that action out.",
  ].join("\n");
}

/**
 * Proposals for a chat message, or null (then the chat answers it as a question).
 * 1. The offline rules read it. A sure reading is used as it is; so is any reading when the AI is off.
 * 2. Otherwise, if it looks like an entry, the AI proposes drafts. Amounts must be ones the user said (grounding);
 *    if the user wrote no digits at all ("five thousand"), the cards say to check the amount the AI read.
 * 3. If the AI has nothing, the rules' guess is shown, or examples of what can be typed.
 */
export async function propose(userId: string, text: string) {
  const offline = parseCommand(text, today());
  const live = aiMode() === "live";
  if (offline.length > 0 && (!live || offline.every(isSure))) return commands.propose(userId, offline, "rules");
  if (offline.length === 0 && !looksLikeEntry(text)) return null; // a question or a chat: the assistant answers it
  if (!live) return { ...(await commands.propose(userId, [], "rules")), examples: EXAMPLES };

  const said = amountsIn(normalize(text));
  let drafts: Draft[] = [];
  try {
    const names = await commands.names(userId);
    const parsed = draftsSchema.safeParse(await generateJson(prompt(names), text));
    drafts = parsed.success ? (parsed.data.actions as Draft[]).filter((d) => said.length === 0 || grounded(d, text)) : [];
  } catch (err) {
    console.error("Gemini could not propose an entry", err); // the rules' reading (if any) is used instead
  }
  if (drafts.length > 0) return commands.propose(userId, drafts, "ai", said.length === 0 ? "The AI read the amount from your words — check it." : undefined);
  if (offline.length > 0) return commands.propose(userId, offline, "rules");
  return { ...(await commands.propose(userId, [], "rules")), examples: EXAMPLES };
}
