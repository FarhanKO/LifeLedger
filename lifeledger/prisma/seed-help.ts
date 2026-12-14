// Seed data for Help & support (shared): the first Help Center articles and four sample support requests
// in different states. Everything is stored in the database; admins edit the articles on /admin/help.
// Article bodies: a blank line between paragraphs, "## " for a heading, "- " for a bullet point.
import type { PrismaClient } from "../src/generated/prisma/client";
import { addSupportHours, RESPONSE_HOURS } from "../src/server/modules/support/rules";

type Article = {
  slug: string; topic: string; title: string; summary: string; body: string;
  keywords?: string[]; audience?: "ALL" | "USER" | "COUNSELLOR"; linkHref?: string;
};

const ARTICLES: Article[] = [
  // ── Getting started ──
  {
    slug: "start-here", topic: "Getting started", title: "Start here: your first week with LifeLedger", linkHref: "/dashboard", audience: "USER",
    summary: "The few things to set up first so every number on your dashboard is about you.",
    keywords: ["setup", "new", "begin", "onboarding"],
    body: `LifeLedger works best once it knows your income, your wallets and your regular bills. This takes about ten minutes, spread over your first week.

## Do these first
- Finish the short life-stage assessment (income type, family, who you support). It sets your emergency-fund target and the advice you see.
- Add your wallets: cash in hand, bKash, Nagad and bank accounts, with today's balance.
- Add regular bills such as rent, internet and loan installments on Bills & Calendar.
- Record spending for a week, or import a bank or bKash statement to start with your history.

## Then look at
- Dashboard: what is safe to spend today, things to know, and suggestions.
- Emergency Fund: how many months you could cover if income stopped.

You can switch between Simple and Detailed at the top of every page. Simple shows the headline numbers; Detailed opens everything.`,
  },
  {
    slug: "simple-and-detailed-view", topic: "Getting started", title: "Simple and Detailed view",
    summary: "Show only the headline numbers, or every detail, on every page.",
    keywords: ["view", "toggle", "too many numbers", "overwhelming"],
    body: `Each page starts in Simple view: a few headline figures, with details one click away under "Show details".

Choose Detailed in the switch at the top of the page to open every section at once. LifeLedger remembers your choice on this device.

Nothing changes in your data when you switch; only how much is shown.`,
  },
  {
    slug: "how-advice-works", topic: "Getting started", title: "Where LifeLedger's numbers and advice come from", audience: "ALL",
    summary: "Every figure is calculated by fixed rules; AI only writes explanations. Personal advice comes from verified counsellors.",
    keywords: ["ai", "advice", "educational", "claude", "gemini", "trust"],
    body: `Every number you see — Safe to Spend, your emergency-fund target, your Resilience Score, a debt payoff date — is calculated by LifeLedger's own rules from the data you entered. The same data always gives the same result.

AI is used only for wording: the "Explain this" text and the AI Assistant chat. Those answers carry an Educational label. The AI never changes your data and only sees a summary without names, phone numbers or account numbers. LifeLedger works fully with AI switched off.

Personal financial advice comes only from Financial Counsellors whose credentials an admin has checked. Their answers carry a Verified Counsellor badge.`,
  },

  // ── Tracking money ──
  {
    slug: "record-income-and-spending", topic: "Tracking money", title: "Record income and spending", linkHref: "/transactions", audience: "USER",
    summary: "Add an entry in a few seconds; LifeLedger suggests the category for you.",
    keywords: ["add", "expense", "transaction", "category", "entry"],
    body: `Open Transactions and choose Add. Pick income or expense, the wallet it came from, the amount and a short description such as "Pathao ride" or "Upwork payment".

LifeLedger suggests a category from the description. If you change it, it learns: the next entry with the same words gets your category.

## Tips
- Moving money between your own wallets (bank to bKash, ATM to cash) is a transfer, not spending. Record it as a transfer so your spending is not counted twice.
- Regular entries such as salary or rent can repeat automatically every month.`,
  },
  {
    slug: "import-a-statement", topic: "Tracking money", title: "Import a bank or bKash statement", linkHref: "/transactions", audience: "USER",
    summary: "Bring in a CSV statement; entries you already recorded are found and not added twice.",
    keywords: ["csv", "bkash", "bank", "statement", "upload", "duplicate", "import"],
    body: `On Transactions, choose Import and select the wallet the statement belongs to, then the CSV file. Before anything is saved you see every line sorted into four groups:

- New: will be added.
- Already imported: the same line from an earlier import. Skipped.
- Matches an entry you typed: same amount within 3 days and a shared word or category. Linked instead of added again.
- Transfer: money moved between your own wallets, such as bank to bKash Add Money, Cash Out or an ATM withdrawal. Saved as a transfer, not spending.

If a line was put in the wrong group, tick "Import as new anyway" for it before you confirm.

## When every line says duplicate
You probably chose the wrong wallet, or this file was imported before. Check the wallet and the dates covered.`,
  },
  {
    slug: "safe-to-spend", topic: "Tracking money", title: "What “Safe to Spend” means", linkHref: "/dashboard", audience: "USER",
    summary: "The money you can spend before your next income without touching bills, savings or essentials.",
    keywords: ["safe", "spend", "dashboard", "daily", "allowance"],
    body: `Safe to Spend starts with the income you have received this month and takes away:

- what you have already spent,
- fixed bills due before your next income,
- savings and goal contributions you planned but have not made yet,
- the part of your essentials budget still to be spent.

What is left is safe to spend; it never shows below zero. The dashboard also divides it by the days to your next income, as a daily amount.

If your income is irregular, LifeLedger plans with a safe baseline: your lowest monthly income of the last six months.`,
  },

  // ── Bills & calendar ──
  {
    slug: "bills-and-reminders", topic: "Bills & calendar", title: "Add bills and get reminders", linkHref: "/bills", audience: "USER",
    summary: "Monthly bills appear on your payment calendar, with a check that your balance covers them.",
    keywords: ["bill", "rent", "emi", "reminder", "due", "calendar"],
    body: `On Bills & Calendar, choose Add bill. Enter the name, amount, the day of the month it is due, how often it repeats and the wallet it is paid from.

The calendar shows every bill for the month. Before each due date LifeLedger checks whether that wallet will hold enough and warns you early if not.

When you pay, choose Mark paid: the payment is recorded in Transactions for you, so you never enter it twice.

Big events such as Eid, a wedding or school admission can be added as countdowns, with how much to set aside each month to be ready.`,
  },
  {
    slug: "connect-google-calendar", topic: "Bills & calendar", title: "Connect Google Calendar", linkHref: "/bills", audience: "USER",
    summary: "Put your bills and sessions in your own Google Calendar, with reminders on your phone.",
    keywords: ["google", "calendar", "sync", "reminder", "connect", "disconnect"],
    body: `On Bills & Calendar, choose Connect Google Calendar and sign in to the Google account whose calendar you use. LifeLedger only asks to manage the events it creates.

Each bill becomes a repeating event with a pop-up reminder one day before and an email three days before. Changes and deletions in LifeLedger are copied to Google.

To stop, choose Disconnect. The events LifeLedger added are removed from your calendar.`,
  },

  // ── Debts & IOUs ──
  {
    slug: "pay-off-debt-faster", topic: "Debts & IOUs", title: "Plan to pay off loans and cards faster", linkHref: "/debts", audience: "USER",
    summary: "See your payoff date and how much interest an extra monthly amount saves.",
    keywords: ["loan", "card", "interest", "avalanche", "snowball", "payoff"],
    body: `Add each loan, card or BNPL with its balance, yearly interest rate and monthly installment. LifeLedger shows the month it will be paid off and the total interest.

Then try an extra monthly amount. Choose how the extra is used:

- Avalanche: highest interest first. Saves the most money.
- Snowball: smallest balance first. Clears whole debts sooner, which keeps many people motivated.

When a debt is cleared, its installment moves to the next one. Your debt-to-income ratio counts formal installments only; money borrowed from friends and family is kept separate.`,
  },
  {
    slug: "dhar-dena-iou-ledger", topic: "Debts & IOUs", title: "Dhar-Dena: money lent to and borrowed from people", linkHref: "/debts", audience: "USER",
    summary: "Keep track of informal loans, send a polite reminder, and see how much is safe to lend.",
    keywords: ["iou", "dhar", "lend", "borrow", "friend", "trust score", "reminder"],
    body: `Record money you lent or borrowed with the person's name, the amount and when it should be repaid. Partial repayments can be added as they come.

## Lending Trust Score
For each person, a score from 0 to 100 based on their history with you: repaying on time, how late, how many loans repaid, how much is still owed and how often they borrow.

## Safe to lend
Before you lend, LifeLedger shows a limit: at most half of a normal month's surplus, never more than your wallets hold after upcoming bills, and lower for people with a weaker repayment record. Your emergency fund is never counted.

Choose Remind to open a polite, pre-written message in WhatsApp or SMS. You edit and send it yourself.`,
  },

  // ── Plans & safety ──
  {
    slug: "emergency-fund-target", topic: "Plans & safety", title: "How your emergency-fund target is set", linkHref: "/emergency-fund", audience: "USER",
    summary: "Three months of essentials, plus more for dependants and for irregular income.",
    keywords: ["emergency", "fund", "target", "months", "runway", "resilience"],
    body: `Your target is a number of months of essential spending:

- 3 months for everyone,
- plus 1 month for each person who depends on you (up to 3),
- plus 3 months if your income is irregular, such as freelancing or business.

Example: a freelancer supporting two parents with ৳25,000 of essentials a month needs 3 + 2 + 3 = 8 months, that is ৳2,00,000.

The page also shows your runway — how long your savings would last if income stopped — and the monthly saving that would close the gap.`,
  },
  {
    slug: "resilience-score", topic: "Plans & safety", title: "Your Resilience Score", linkHref: "/emergency-fund", audience: "USER",
    summary: "A score from 0 to 100 for how well you could handle a money shock, and the one step that raises it most.",
    keywords: ["score", "resilience", "stable", "improve"],
    body: `The score combines four things:

- runway: how many months your savings cover (35%),
- savings rate (25%),
- debt-to-income ratio (25%),
- how stable your income is (15%).

Under the score, LifeLedger tries a few realistic actions and shows the one that would raise it most. The score is recalculated every month, so you can see the trend.`,
  },

  // ── Counsellors & sessions ──
  {
    slug: "book-a-counsellor", topic: "Counsellors & sessions", title: "Book and pay for a counsellor session", linkHref: "/counsellors", audience: "USER",
    summary: "Choose a verified counsellor, pick a time, pay by bKash, Nagad or card, and join by Google Meet.",
    keywords: ["counsellor", "book", "session", "pay", "sslcommerz", "meet", "video"],
    body: `On Counsellors, filter by topic, language, fee or rating and open a profile to see open time slots. Choose a slot and describe what you want help with.

When the counsellor confirms, pay through SSLCommerz with bKash, Nagad or a card. Your receipt is saved on Sessions.

The counsellor starts the Google Meet call from 15 minutes before the session; a Join button then appears on your session.

You can share parts of your finances with the counsellor for a limited time, read-only. Every time they open it is recorded, and you can stop sharing at any time.`,
  },
  {
    slug: "cancel-and-refund", topic: "Counsellors & sessions", title: "Cancel a session and get a refund", linkHref: "/sessions", audience: "USER",
    summary: "Cancel 12 hours or more before the start for a full refund.",
    keywords: ["cancel", "refund", "reschedule", "money back", "charged"],
    body: `Open the session on Sessions and choose Cancel.

- 12 hours or more before the start: the full fee is refunded.
- Less than 12 hours before: no refund.
- If the counsellor cancels, you always get the full fee back.

If money was taken but the session does not show as paid, or you were charged twice, contact support with the topic "Payments & sessions" and the transaction ID from your bKash, Nagad or card message. These requests are answered first.`,
  },
  {
    slug: "counsellor-verification", topic: "Counsellors & sessions", title: "Getting verified as a counsellor", linkHref: "/counsellor", audience: "COUNSELLOR",
    summary: "How the application works and what happens after an admin approves it.",
    keywords: ["verify", "application", "pending", "approved", "rejected", "credential"],
    body: `When you sign up as a counsellor you send your credential, years of experience, fee, topics and languages. An admin checks them before you are listed for users to book.

While your application is pending you can log in and see its status on My desk. If it is not approved, the reason is shown there.

Once approved, set your available time slots on My desk. Your answers in the Community then carry the Verified Counsellor badge.`,
  },
  {
    slug: "running-a-session", topic: "Counsellors & sessions", title: "Running a paid session", linkHref: "/counsellor", audience: "COUNSELLOR",
    summary: "Confirm requests, start the Google Meet call, add notes and an action plan, and see your earnings.",
    keywords: ["session", "meet", "call", "notes", "action plan", "earnings", "commission"],
    body: `Confirm or decline each booking request on My desk. The user pays after you confirm.

From 15 minutes before the start, choose Start call. LifeLedger creates the Google Meet room from your connected Google Calendar; if it is not connected, paste a room from meet.google.com/new. The user sees the Join button only after you start.

If the user shared their finances, you can read the parts they chose until the time they set; every view is recorded.

After the session, add private notes, a follow-up and action-plan tasks for the user. Earnings shows each paid session and your share after the platform's commission; refunded sessions earn nothing.`,
  },

  // ── Account & privacy ──
  {
    slug: "sign-in-options", topic: "Account & privacy", title: "Signing in: password or Google",
    summary: "Use your email and password, or Continue with Google.",
    keywords: ["login", "log in", "password", "google", "sign in", "locked out"],
    body: `You can log in with your email and password, or choose Continue with Google.

If you signed up with an email and password, using Google with the same, verified email address links the two: from then on either way works.

An account made with Google has no password. Use Continue with Google to log in.

LifeLedger will never ask for your password, a PIN or a one-time code by email, phone or chat. If you cannot log in or think someone else used your account, contact support with the topic "Account & sign-in"; these requests are answered first.`,
  },
  {
    slug: "your-data-and-privacy", topic: "Account & privacy", title: "Your data and who can see it",
    summary: "What LifeLedger stores, what counsellors and AI can see, and how to ask about your data.",
    keywords: ["privacy", "data", "share", "delete", "export", "security"],
    body: `LifeLedger stores the information you enter: wallets, transactions, bills, debts, goals and your assessment answers. It never asks for bank passwords, PINs or card numbers.

- Counsellors see your finances only if you share them, only the parts you choose, read-only and until the time you set. Every view is recorded.
- AI features receive a summary without names, phone numbers or account numbers, and cannot change your data.
- Household members see only what you add to the shared household.

To ask what we hold about you, or to have your account and data deleted, contact support with the topic "My data & privacy". These requests are answered first.`,
  },
];

export async function seedHelp(prisma: PrismaClient, now: Date) {
  // Articles: each topic keeps the order written above.
  const order = new Map<string, number>();
  for (const a of ARTICLES) {
    const n = order.get(a.topic) ?? 0;
    order.set(a.topic, n + 1);
    await prisma.helpArticle.create({ data: { ...a, keywords: a.keywords ?? [], sortOrder: n, createdAt: now, updatedAt: now } });
  }

  const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });
  const [rafi, karim, mim, counsellor, admin] = await Promise.all(
    ["rafi@", "karim@", "mim@", "counsellor@", "admin@"].map((e) => user(`${e}lifeledger.test`)),
  );

  // A few "Was this helpful?" answers.
  const article = (slug: string) => prisma.helpArticle.findUniqueOrThrow({ where: { slug } });
  const votes: [string, string, boolean][] = [
    ["import-a-statement", rafi.id, true], ["import-a-statement", karim.id, true], ["safe-to-spend", rafi.id, true],
    ["emergency-fund-target", mim.id, true], ["dhar-dena-iou-ledger", karim.id, false],
  ];
  for (const [slug, userId, helpful] of votes) await prisma.helpVote.create({ data: { articleId: (await article(slug)).id, userId, helpful } });

  // Sample requests. Times are Dhaka wall-clock hours before "now" (Mon 9 Nov 2026, 10:00 with SIM_TIME).
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
  type Msg = { from: "user" | "staff"; hoursAgo: number; body: string };
  async function ticket(owner: { id: string }, t: { category: string; subject: string; priority: "NORMAL" | "HIGH"; status: "OPEN" | "ANSWERED" | "CLOSED"; messages: Msg[] }) {
    const opened = hoursAgo(t.messages[0].hoursAgo);
    const last = hoursAgo(t.messages[t.messages.length - 1].hoursAgo);
    const lastUserMsg = [...t.messages].reverse().find((m) => m.from === "user")!;
    const firstStaff = t.messages.find((m) => m.from === "staff");
    const created = await prisma.supportTicket.create({
      data: {
        userId: owner.id, category: t.category, subject: t.subject, priority: t.priority, status: t.status,
        responseDueAt: addSupportHours(hoursAgo(lastUserMsg.hoursAgo), RESPONSE_HOURS[t.priority]),
        firstResponseAt: firstStaff ? hoursAgo(firstStaff.hoursAgo) : null,
        closedAt: t.status === "CLOSED" ? last : null, createdAt: opened, updatedAt: last,
      },
    });
    for (const m of t.messages) {
      await prisma.supportMessage.create({
        data: { ticketId: created.id, authorId: m.from === "staff" ? admin.id : owner.id, fromStaff: m.from === "staff", body: m.body, createdAt: hoursAgo(m.hoursAgo) },
      });
    }
  }

  await ticket(rafi, {
    category: "BUG", subject: "bKash statement import marks every line as already imported", priority: "NORMAL", status: "ANSWERED",
    messages: [
      { from: "user", hoursAgo: 46, body: "I downloaded my October bKash statement as CSV and imported it, but the preview says every single line is already imported. I have never imported this file before." },
      { from: "staff", hoursAgo: 42, body: "Thanks for the details, Rafi. The import compares each line with what is already in the wallet you choose, and your bKash wallet already holds these October entries from an earlier import of the same month (Sunday 1 November). So nothing is missing — those lines are correctly skipped. If one line really is new, tick “Import as new anyway” next to it before you confirm." },
    ],
  });
  await ticket(karim, {
    category: "PAYMENTS", subject: "Charged twice for my counsellor session", priority: "HIGH", status: "OPEN",
    messages: [{ from: "user", hoursAgo: 0.3, body: "I paid ৳1,000 with bKash for my session on Monday and the payment page timed out, so I paid again. bKash shows two payments (TrxID ending 4F2K and 4F9Q) but the session shows one." }],
  });
  await ticket(counsellor, {
    category: "OTHER", subject: "Can I offer evening slots after 8 pm?", priority: "NORMAL", status: "OPEN",
    messages: [{ from: "user", hoursAgo: 89.5, body: "Many of my clients work until late. Is it possible to add time slots after 8 pm on weekdays, or is there a limit on session hours?" }],
  });
  await ticket(mim, {
    category: "NUMBERS", subject: "Why is my emergency-fund target so high?", priority: "NORMAL", status: "CLOSED",
    messages: [
      { from: "user", hoursAgo: 120, body: "I am a student with a small tuition income. The app says I need 6 months of essentials saved. Is this a mistake?" },
      { from: "staff", hoursAgo: 117, body: "It is not a mistake: the target is 3 months for everyone plus 3 more because tuition income changes month to month. The guide “How your emergency-fund target is set” in the Help Center shows the full rule. As your income becomes regular, update your assessment and the target will drop." },
      { from: "user", hoursAgo: 116, body: "That makes sense, thank you!" },
    ],
  });

  console.log(`Help & support: ${ARTICLES.length} articles, 4 sample requests`);
}
