// Quick entry from the chat (Layer 3, pure rules, no AI, works offline).
// Reads what the user typed or said — English, Banglish or Bangla — and turns it into drafts such as
// "an expense of ৳10 for Rickshaw from Cash". Drafts are only proposals: the user confirms each one in the chat
// before anything is saved (service.ts). Text these rules can't read goes to the AI, which may only propose
// drafts of the same shape (ai/commands.ts); it never saves anything itself.
//
// "I use 10 taka in rickshaw"         → EXPENSE ৳10 "Rickshaw" (Transport)
// "রিকশায় ১০ টাকা, দুপুরের খাবার ১২০"  → two expenses
// "got 57400 salary in bank"          → INCOME ৳57,400 to the bank
// "bkash theke 500 cash e"            → TRANSFER ৳500 bKash → Cash
// "Arif ke 2000 dhar dilam"           → LEND ৳2,000 to Arif

export type WalletHint = "CASH" | "BKASH" | "NAGAD" | "BANK";
export type GoalKind = "MARRIAGE" | "EDUCATION" | "TRAVEL" | "HOME" | "HAJJ" | "GADGET" | "OTHER";

/** One thing the user asked for. Amounts are in taka, dates are YYYY-MM-DD. */
export type Draft =
  | { kind: "EXPENSE" | "INCOME"; amount: number; what: string; category?: string; wallet?: WalletHint; date?: string }
  | { kind: "TRANSFER"; amount: number; from: WalletHint; to: WalletHint; date?: string }
  | { kind: "GOAL_NEW"; name: string; amount: number; by: string; goalKind: GoalKind }
  | { kind: "GOAL_ADD"; amount: number; goal: string; wallet?: WalletHint }
  | { kind: "FUND_ADD"; amount: number; wallet?: WalletHint }
  | { kind: "LEND" | "BORROW"; amount: number; person: string; due?: string; wallet?: WalletHint }
  | { kind: "REPAID_TO_ME" | "I_REPAID"; amount: number; person: string; wallet?: WalletHint }
  | { kind: "BILL_PAY"; bill: string; amount?: number; wallet?: WalletHint }
  | { kind: "BILL_NEW"; name: string; amount: number; dueDay: number; category?: string; wallet?: WalletHint }
  | { kind: "BUDGET_SET"; category: string; amount: number }
  | { kind: "EVENT_NEW"; name: string; amount: number; on: string };

// ── Matching words in English and Bangla ──

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Same spelling for everyone: NFC (Bangla য় has two spellings), Bangla digits → 0-9, lower case, single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const isBangla = (word: string) => /[\u0980-\u09FF]/.test(word);
// Bangla nouns take endings: রিকশায় (in the rickshaw), বাজারে (at the market), আরিফকে (to Arif), আরিফের (Arif's).
const BN_ENDING = "(?:য়|তে|কেই|কে|রে|ের|এর|ে|র)?";
const NOT_LETTER_BEFORE = "(?<![\\p{L}\\p{M}])";
const NOT_LETTER_AFTER = "(?![\\p{L}\\p{M}])";

/** A regex that finds any of the words as whole words; English words may end in s/es, Bangla ones in a case ending. */
function wordsRe(words: string[]): RegExp {
  const parts = words.map((w) => {
    const word = normalize(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
    return isBangla(w) ? `${word}${BN_ENDING}` : `${word}(?:s|es)?`;
  });
  return new RegExp(`${NOT_LETTER_BEFORE}(?:${parts.join("|")})${NOT_LETTER_AFTER}`.normalize("NFC"), "u");
}

const has = (t: string, words: string[]) => wordsRe(words).test(t);

// ── Categories (checked in this order, so "রিকশা ভাড়া" is Transport before "ভাড়া" can mean Rent) ──

const EXPENSE_WORDS: [category: string, words: string[]][] = [
  ["Transport", ["rickshaw", "riksha", "rikshaw", "cng", "bus", "uber", "pathao", "obhai", "train", "taxi", "launch", "fare", "রিকশা", "রিক্সা", "সিএনজি", "বাস", "ট্রেন", "উবার", "পাঠাও", "লঞ্চ"]],
  ["Eating out", ["lunch", "dinner", "breakfast", "snack", "tea", "cha", "coffee", "restaurant", "food", "foodpanda", "kfc", "burger", "pizza", "biriyani", "nasta", "নাস্তা", "চা", "কফি", "খাবার", "রেস্টুরেন্ট", "বিরিয়ানি"]],
  ["Groceries", ["bazar", "bajar", "grocery", "groceries", "rice", "chal", "vegetable", "fish", "meat", "egg", "milk", "shwapno", "chaldal", "বাজার", "চাল", "ডাল", "সবজি", "মাছ", "মাংস", "ডিম", "দুধ"]],
  ["Health", ["medicine", "doctor", "pharmacy", "hospital", "osudh", "ঔষধ", "ওষুধ", "ডাক্তার", "হাসপাতাল"]],
  ["Mobile recharge", ["recharge", "flexiload", "mb", "gp", "robi", "banglalink", "রিচার্জ"]],
  ["Utilities", ["electricity", "current", "gas", "water", "internet", "wifi", "desco", "dpdc", "titas", "wasa", "বিদ্যুৎ", "কারেন্ট", "গ্যাস", "পানি", "ইন্টারনেট"]],
  ["Rent", ["rent", "house rent", "basa vara", "ভাড়া", "বাসা ভাড়া"]],
  ["Education", ["tuition", "course", "book", "school", "college", "fee", "coaching", "বই", "টিউশন", "কোচিং", "ফি"]],
  ["Family support", ["parents", "abba", "ammu", "mother", "father", "family", "বাবা", "মা", "আব্বা", "আম্মা", "পরিবার"]],
  ["Clothing", ["shirt", "clothes", "dress", "shoe", "pant", "punjabi", "saree", "জামা", "কাপড়", "জুতা", "পাঞ্জাবি", "শাড়ি"]],
  ["Entertainment", ["movie", "cinema", "game", "concert", "সিনেমা"]],
  ["Subscriptions", ["netflix", "spotify", "youtube", "subscription"]],
  ["Shopping", ["shopping", "daraz", "gift", "শপিং", "উপহার"]],
];

const INCOME_WORDS: [category: string, words: string[]][] = [
  ["Salary", ["salary", "beton", "বেতন", "স্যালারি"]],
  ["Freelance income", ["upwork", "fiverr", "freelance", "client", "project", "ফ্রিল্যান্স", "ক্লায়েন্ট"]],
  ["Remittance", ["remittance", "রেমিট্যান্স"]],
  ["Business income", ["business", "sale", "sold", "ব্যবসা", "বিক্রি"]],
  ["Festival bonus", ["bonus", "বোনাস"]],
];

/** The category a description points to, or undefined (the tracker then uses its own learned rules). */
export function categoryOf(text: string, type: "EXPENSE" | "INCOME"): string | undefined {
  const t = normalize(text);
  return (type === "INCOME" ? INCOME_WORDS : EXPENSE_WORDS).find(([, words]) => has(t, words))?.[0];
}

// ── Wallets ──

const WALLET_WORDS: [WalletHint, string[]][] = [
  ["BKASH", ["bkash", "bikash", "বিকাশ"]],
  ["NAGAD", ["nagad", "নগদ"]],
  ["BANK", ["bank", "dbbl", "card", "ব্যাংক", "ব্যাঙ্ক", "কার্ড"]],
  ["CASH", ["cash", "hand", "ক্যাশ", "হাতে"]],
];

/** Wallets named in the text, in the order they appear. */
function walletsIn(t: string): { hint: WalletHint; at: number; end: number }[] {
  const found: { hint: WalletHint; at: number; end: number }[] = [];
  for (const [hint, words] of WALLET_WORDS) {
    const m = wordsRe(words).exec(t);
    if (m) found.push({ hint, at: m.index, end: m.index + m[0].length });
  }
  return found.sort((a, b) => a.at - b.at);
}

// ── Dates ──

const MONTHS: [number, string[]][] = [
  [1, ["jan", "january", "জানুয়ারি"]], [2, ["feb", "february", "ফেব্রুয়ারি"]], [3, ["mar", "march", "মার্চ"]],
  [4, ["apr", "april", "এপ্রিল"]], [5, ["may", "মে"]], [6, ["jun", "june", "জুন"]], [7, ["jul", "july", "জুলাই"]],
  [8, ["aug", "august", "আগস্ট"]], [9, ["sep", "sept", "september", "সেপ্টেম্বর"]], [10, ["oct", "october", "অক্টোবর"]],
  [11, ["nov", "november", "নভেম্বর"]], [12, ["dec", "december", "ডিসেম্বর"]],
];
const MONTH_RE = MONTHS.flatMap(([, names]) => names).map((n) => normalize(n)).sort((a, b) => b.length - a.length).join("|");
const monthNo = (name: string) => MONTHS.find(([, names]) => names.some((n) => normalize(n) === name))![0];

const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const plusDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
function plusMonths(d: Date, n: number) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  const target = new Date(Date.UTC(y, m, 1));
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), lastDay(target.getUTCFullYear(), target.getUTCMonth() + 1))));
}

/**
 * The date named in the text, and the text without it (so its numbers are not read as amounts).
 * "2027-03-20" · "20 march 2027" · "march 20" · "dec 2027" (end of that month) · "in 6 months" / "৬ মাসে" ·
 * "next month" · "yesterday" / "গতকাল" · "tomorrow". A date with no year that has passed means next year.
 */
export function takeDate(t: string, today: Date): { date?: string; rest: string } {
  const cut = (m: RegExpExecArray) => t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
  let m: RegExpExecArray | null;
  if ((m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t))) return { date: `${m[1]}-${m[2]}-${m[3]}`, rest: cut(m) };
  const withYear = (y: string | undefined, mon: number, day: number) => {
    let year = y ? Number(y) : today.getUTCFullYear();
    if (!y && Date.UTC(year, mon - 1, day) < today.getTime()) year += 1;
    return `${year}-${pad(mon)}-${pad(Math.min(day, lastDay(year, mon)))}`;
  };
  if ((m = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_RE})${NOT_LETTER_AFTER},?\\s*(\\d{4})?`, "u").exec(t)))
    return { date: withYear(m[3], monthNo(m[2]), Number(m[1])), rest: cut(m) };
  if ((m = new RegExp(`${NOT_LETTER_BEFORE}(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s*(\\d{4}))?`, "u").exec(t)))
    return { date: withYear(m[3], monthNo(m[1]), Number(m[2])), rest: cut(m) };
  if ((m = new RegExp(`${NOT_LETTER_BEFORE}(${MONTH_RE}),?\\s+(\\d{4})`, "u").exec(t))) {
    const mon = monthNo(m[1]), year = Number(m[2]);
    return { date: `${year}-${pad(mon)}-${pad(lastDay(year, mon))}`, rest: cut(m) };
  }
  // "in 6 months", not "500 monthly": the number stands alone and "month" is a whole word (Bangla may add an ending).
  if ((m = /(?:in|within)?\s*(?<![\d.,])(\d{1,3})\s*(?:months?(?![a-z])|mas(?![a-z])|mash(?![a-z])|মাস\S*)/u.exec(t))) return { date: ymdOf(plusMonths(today, Number(m[1]))), rest: cut(m) };
  if ((m = /(?:in|within)?\s*(?<![\d.,])(\d{1,2})\s*(?:years?(?![a-z])|bochor(?![a-z])|বছর\S*)/u.exec(t))) return { date: ymdOf(plusMonths(today, 12 * Number(m[1]))), rest: cut(m) };
  if ((m = wordsRe(["next month", "agami mas", "আগামী মাস"]).exec(t))) return { date: ymdOf(plusMonths(today, 1)), rest: cut(m) };
  if ((m = wordsRe(["yesterday", "gotokal", "গতকাল", "গতকালকে"]).exec(t))) return { date: ymdOf(plusDays(today, -1)), rest: cut(m) };
  if ((m = wordsRe(["tomorrow", "agamikal", "আগামীকাল"]).exec(t))) return { date: ymdOf(plusDays(today, 1)), rest: cut(m) };
  return { rest: t };
}

/** A day of the month for a bill: "on 5th", "5 tarikh", "৫ তারিখে". */
function takeDueDay(t: string): { day?: number; rest: string } {
  const m = /(?<!\d)(\d{1,2})\s*(?:st|nd|rd|th|tarikh|তারিখ)\S*/u.exec(t);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 31) return { rest: t };
  return { day: Number(m[1]), rest: t.slice(0, m.index) + " " + t.slice(m.index + m[0].length) };
}

// ── Amounts ──

const SCALE: [RegExp, number][] = [[/^(k|hajar|hazar|হাজার)$/u, 1_000], [/^(lakh|lac|লাখ|লক্ষ)$/u, 1_00_000]];

/** Every amount in the (normalized) text, in taka: "1,500" → 1500, "2.5k" → 2500, "৩ হাজার" → 3000, "1 lakh" → 100000. */
export function amountsIn(text: string): number[] {
  const found: number[] = [];
  const t = text.replace(/(\d)(tk|taka|bdt|টাকা|৳)/gu, "$1 $2"); // "10tk" → "10 tk"
  // Not the decimals of another number ("2.5"), but a dot from voice typing may sit right before one ("I used.10").
  for (const m of t.matchAll(/(?<!\d)(?<!\d\.)(\d[\d,]*(?:\.\d{1,2})?)\s*(k|hajar|hazar|হাজার|lakh|lac|লাখ|লক্ষ)?(?![\d\p{L}])/gu)) {
    const value = Number(m[1].replace(/,/g, ""));
    const scale = m[2] ? SCALE.find(([re]) => re.test(m[2]))![1] : 1;
    if (value > 0) found.push(Math.round(value * scale * 100) / 100);
  }
  return found;
}

// ── Words that are not names or descriptions ──

const STOP = new Set(
  [
    "i", "me", "my", "mine", "we", "the", "a", "an", "on", "in", "at", "for", "to", "from", "of", "with", "by", "and", "is", "was",
    "use", "used", "spend", "spent", "pay", "paid", "bought", "buy", "gave", "give", "got", "get", "received", "receive", "earned",
    "add", "added", "new", "create", "set", "make", "today", "money", "taka", "tk", "bdt", "please", "pls", "it", "this", "that",
    "cost", "costs", "expense", "income", "into", "out", "move", "moved", "transfer", "transferred", "send", "sent", "deposit",
    "goal", "goals", "saving", "savings", "save", "budget", "bill", "bills", "every", "month", "monthly", "per", "lent", "lend",
    "borrowed", "borrow", "loan", "back", "returned", "return", "repaid", "repay", "due", "plan", "countdown", "event", "needs", "need",
    "ke", "k", "theke", "e", "te", "er", "diye", "dilam", "korlam", "kinlam", "holo", "lagse", "laglo", "dhar", "nilam", "pelam",
    "ferot", "dilo", "joma", "khoroch", "ajke", "aj", "kore", "jonno", "notun", "ta", "ti", "salary", "bonus",
    "till", "until", "within", "year", "years", "months", "next", "yesterday", "tomorrow", "tarikh", "bochor", "mas", "mash",
    "ইন", "বছর", "আগামী", "আগামীকাল", "গতকাল", "তারিখ", "পর্যন্ত", "মধ্যে",
    "আমি", "আমার", "আজ", "আজকে", "টাকা", "খরচ", "দিলাম", "দিয়েছি", "করলাম", "কিনলাম", "হলো", "হল", "লাগল", "দিয়ে", "থেকে",
    "জন্য", "নতুন", "ধার", "নিলাম", "নিয়েছি", "পেলাম", "পেয়েছি", "ফেরত", "দিল", "দিয়েছে", "শোধ", "করেছে", "করল", "জমা",
    "বিল", "বাজেট", "লক্ষ্য", "গোল", "সেট", "করো", "কর", "আর", "এবং", "টা", "টি", "প্রতি", "মাসে", "মাস", "তে", "এ",
  ].map((w) => normalize(w)),
);

const WALLET_TOKENS = new Set(WALLET_WORDS.flatMap(([, words]) => words.map((w) => normalize(w))));

/** Drop a Bangla case ending so "রিকশায়" → "রিকশা", "আরিফকে" → "আরিফ". */
function bnStem(word: string): string {
  if (!isBangla(word) || word.length < 3) return word;
  return word.replace(new RegExp(`(?:য়|তে|কেই|কে|রে|ের|এর|ে)$`.normalize("NFC"), "u"), "");
}

/**
 * The user's own words left after amounts, currency, wallets, dates and filler are removed: the description of
 * an expense, a person's name or a goal's name. Original capitals are kept ("Arif"), the first letter is raised.
 */
export function leftover(text: string, extraStop: string[] = []): string {
  const extra = new Set(extraStop.map((w) => normalize(w)));
  const words = text
    .normalize("NFC")
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .split(/[\s,.;:!?/()"'৳-]+/u)
    .filter(Boolean)
    .filter((w) => {
      const low = w.toLowerCase();
      return !/\d/.test(low) && !STOP.has(low) && !STOP.has(bnStem(low)) && !WALLET_TOKENS.has(bnStem(low)) && !extra.has(low) && !SCALE.some(([re]) => re.test(low));
    })
    .map(bnStem);
  const out = words.join(" ").trim();
  return out ? out[0].toUpperCase() + out.slice(1) : "";
}

// ── Reading one request ──

const QUESTION_START = /^(how|what|why|when|where|which|who|can|could|should|shall|is|am|are|do|does|did|will|would|kivabe|keno|koto|ki)\b/;

/** A question goes to the assistant, not to quick entry. */
export function isQuestion(t: string): boolean {
  return t.endsWith("?") || QUESTION_START.test(t) || has(t, ["কত", "কি", "কী", "কেন", "কিভাবে", "কীভাবে", "কোথায়", "কখন"]);
}

const W = {
  fund: ["emergency", "emergency fund", "ef", "ইমার্জেন্সি", "জরুরি"],
  goal: ["goal", "lokkho", "লক্ষ্য", "গোল"],
  newWords: ["new", "create", "start", "set up", "setup", "notun", "নতুন", "বানাও", "শুরু"],
  saveFor: ["save for", "saving for", "er jonno joma", "জন্য জমাতে", "জন্য জমাব"],
  budget: ["budget", "বাজেট"],
  bill: ["bill", "বিল"],
  billNew: ["add", "new", "create", "every month", "monthly", "proti mash", "notun", "প্রতি মাসে", "নতুন", "যোগ"],
  paid: ["paid", "pay", "cleared", "dilam", "diyechi", "দিলাম", "দিয়েছি", "পরিশোধ", "শোধ"],
  event: ["countdown", "event", "ইভেন্ট"],
  transfer: ["transfer", "transferred", "move", "moved", "theke", "থেকে", "from", "cash out", "cashout", "ক্যাশ আউট"],
  iRepaid: ["paid back to", "i paid back", "i returned", "returned to", "repaid", "ferot dilam", "shodh korlam", "ফেরত দিলাম", "শোধ করলাম", "শোধ দিলাম"],
  repaidToMe: ["paid me back", "paid back", "returned", "gave back", "ferot dilo", "ferot dise", "ফেরত দিল", "ফেরত দিয়েছে", "শোধ করেছে", "শোধ করল"],
  lend: ["lent", "lend", "loaned", "dhar dilam", "dhar disi", "ধার দিলাম", "ধার দিয়েছি"],
  borrow: ["borrowed", "borrow", "took loan", "dhar nilam", "dhar nisi", "ধার নিলাম", "ধার নিয়েছি", "ধার আনলাম"],
  income: ["got", "received", "receive", "earned", "income", "salary", "paid me", "gave me", "salami", "সালামি", "pelam", "paisi", "পেলাম", "পেয়েছি", "আয়", "ইনকাম", "বেতন", "স্যালারি"],
};

const GOAL_KINDS: [GoalKind, string[]][] = [
  ["MARRIAGE", ["wedding", "marriage", "biye", "বিয়ে"]],
  ["HAJJ", ["hajj", "umrah", "হজ", "ওমরাহ"]],
  ["EDUCATION", ["education", "study", "masters", "admission", "পড়াশোনা"]],
  ["TRAVEL", ["travel", "trip", "tour", "ভ্রমণ", "ট্যুর"]],
  ["HOME", ["home", "house", "flat", "land", "বাড়ি", "ফ্ল্যাট"]],
  ["GADGET", ["laptop", "phone", "mobile", "bike", "camera", "ল্যাপটপ", "ফোন", "বাইক"]],
];

/** Read one request (one sentence) into a draft, or null if these rules can't tell what is wanted. */
export function parseOne(text: string, today: Date): Draft | null {
  const t0 = normalize(text);
  if (!t0 || isQuestion(t0)) return null;
  const { date, rest: t } = takeDate(t0, today);
  const amounts = amountsIn(t);
  const amount = amounts[0];
  const wallets = walletsIn(t);
  const wallet = wallets[0]?.hint;
  const words = (extra: string[] = []) => leftover(text.replace(/\d{4}-\d{2}-\d{2}/g, " "), [...extra, ...MONTHS.flatMap(([, n]) => n)]);

  // Paying a bill needs no amount ("paid the DESCO bill"); everything else does.
  if (has(t, W.bill) && has(t, W.paid) && !has(t, W.billNew)) {
    return { kind: "BILL_PAY", bill: words(W.paid), ...(amount ? { amount } : {}), ...(wallet ? { wallet } : {}) };
  }
  if (!amount) return null;

  if (has(t, W.fund)) return { kind: "FUND_ADD", amount, ...(wallet ? { wallet } : {}) };

  if (has(t, W.budget)) {
    const category = categoryOf(t, "EXPENSE");
    return category ? { kind: "BUDGET_SET", category, amount } : null;
  }

  if (has(t, W.event) && date) return { kind: "EVENT_NEW", name: words() || "Big event", amount, on: date };

  if (has(t, W.bill) && has(t, W.billNew)) {
    const { day, rest } = takeDueDay(t);
    const billAmount = amountsIn(rest)[0];
    if (!day || !billAmount) return null;
    return { kind: "BILL_NEW", name: words(W.billNew), amount: billAmount, dueDay: day, ...(categoryOf(t, "EXPENSE") ? { category: categoryOf(t, "EXPENSE") } : {}), ...(wallet ? { wallet } : {}) };
  }

  const wantsNewGoal = (has(t, W.goal) && has(t, W.newWords)) || has(t, W.saveFor);
  if (wantsNewGoal && date) {
    const goalKind = GOAL_KINDS.find(([, w]) => has(t, w))?.[0] ?? "OTHER";
    return { kind: "GOAL_NEW", name: words([...W.newWords, ...W.saveFor]) || "New goal", amount, by: date, goalKind };
  }
  if (has(t, W.goal)) return { kind: "GOAL_ADD", amount, goal: words(), ...(wallet ? { wallet } : {}) };

  // Money between two of the user's own wallets. "cash out 2000 from bkash" names only one: the other is Cash.
  const cashOut = has(t, ["cash out", "cashout", "ক্যাশ আউট"]);
  if (has(t, W.transfer) && (wallets.length >= 2 || (cashOut && wallets.some((w) => w.hint !== "CASH")))) {
    if (cashOut && wallets.length < 2) return { kind: "TRANSFER", amount, from: wallets.find((w) => w.hint !== "CASH")!.hint, to: "CASH", ...(date ? { date } : {}) };
    // The wallet followed by "theke/থেকে", or after "from", is the source; otherwise the first one named.
    const source = wallets.find((w) => /^\s*(theke|থেকে)/u.test(t.slice(w.end)) || /from\s*$/.test(t.slice(0, w.at))) ?? wallets[0];
    const target = wallets.find((w) => w !== source)!;
    return { kind: "TRANSFER", amount, from: source.hint, to: target.hint, ...(date ? { date } : {}) };
  }

  // IOUs with a person. "I paid back" is checked before "paid back", which means they paid me.
  const loanWords = [...W.iRepaid, ...W.repaidToMe, ...W.lend, ...W.borrow];
  if (has(t, W.iRepaid) || /^(?:i\s+)?(?:paid back|repaid|returned|gave back)\b/.test(t)) return { kind: "I_REPAID", amount, person: words(loanWords), ...(wallet ? { wallet } : {}) };
  if (has(t, W.repaidToMe)) return { kind: "REPAID_TO_ME", amount, person: words(loanWords), ...(wallet ? { wallet } : {}) };
  if (has(t, W.lend)) return { kind: "LEND", amount, person: words(loanWords), ...(date ? { due: date } : {}), ...(wallet ? { wallet } : {}) };
  if (has(t, W.borrow)) return { kind: "BORROW", amount, person: words(loanWords), ...(date ? { due: date } : {}), ...(wallet ? { wallet } : {}) };

  const type = has(t, W.income) ? "INCOME" : "EXPENSE";
  const category = categoryOf(t, type);
  const what = words(W.income) || category || (type === "INCOME" ? "Income" : "Expense");
  return { kind: type, amount, what, ...(category ? { category } : {}), ...(wallet ? { wallet } : {}), ...(date ? { date } : {}) };
}

/**
 * Read a whole message. Several entries in one message ("rickshaw 50, lunch 120", "চা ২০ আর বাস ৩০") are split
 * on commas, full stops (. and ।), new lines and "and/ar/আর/এবং" — but only when every piece reads on its own; otherwise the message is
 * read as one request. Returns [] when the rules can't read it (then the AI may try, see ai/commands.ts).
 */
export function parseCommand(text: string, today: Date): Draft[] {
  const pieces = text.split(/[,;\n।]|(?<!\d)\.(?!\d)|\s+(?:and|ar|আর|এবং)\s+/u).map((p) => p.trim()).filter(Boolean);
  if (pieces.length > 1) {
    const drafts = pieces.map((p) => parseOne(p, today));
    if (drafts.every((d) => d !== null)) return drafts as Draft[];
  }
  const one = parseOne(text, today);
  return one ? [one] : [];
}

/**
 * A sure reading: anything but a plain expense or income whose category the rules couldn't tell. When the AI is on,
 * an unsure reading is shown to the AI first ("Mom gave me 500 for eid salami" is income, not an expense).
 */
export function isSure(d: Draft): boolean {
  return !((d.kind === "EXPENSE" || d.kind === "INCOME") && !d.category);
}

/** Worth asking the AI to propose an entry: not a question, and it has an amount or an entry word. */
export function looksLikeEntry(text: string): boolean {
  const t = normalize(text);
  if (!t || isQuestion(t)) return false;
  return amountsIn(t).length > 0 || has(t, [...W.paid, ...W.lend, ...W.borrow, ...W.income, ...W.newWords, "spent", "bought", "খরচ", "কিনলাম"]);
}

/**
 * The AI may only use amounts the user actually said: every amount in its drafts must be one of the amounts
 * in the user's words (Khata Pilot's grounding check). A draft with an invented number is dropped.
 */
export function grounded(draft: Draft, text: string): boolean {
  const said = amountsIn(normalize(text));
  const used = "amount" in draft && draft.amount !== undefined ? [draft.amount] : [];
  return used.every((a) => said.includes(a));
}

/** The best match for a name the user typed among their own goals, bills or people: "laptop" → "Laptop upgrade". */
export function bestMatch<T extends { name: string }>(query: string, items: T[]): T | undefined {
  const q = normalize(query);
  if (!q) return undefined;
  const words = (s: string) => normalize(s).split(/[\s'’-]+/).filter((w) => w.length >= 3);
  const score = (name: string) => {
    const n = normalize(name);
    if (n === q) return 3;
    if (n.includes(q) || q.includes(n)) return 2;
    return words(name).some((w) => words(query).includes(w)) ? 1 : 0;
  };
  const ranked = items.map((item) => ({ item, s: score(item.name) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return ranked[0]?.item;
}
