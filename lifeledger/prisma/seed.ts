// Demo data. Numbers match the Figma screens for the persona Rafi Ahmed (Dhaka freelancer),
// "today" = Mon 9 Nov 2026 (SIM_TIME). Run with: npx prisma db seed
// Demo logins (all use DEMO_PASSWORD): rafi@lifeledger.test (user), mim@lifeledger.test (user),
// counsellor@lifeledger.test (verified counsellor), sadia@lifeledger.test (counsellor awaiting verification),
// jahid@lifeledger.test (counsellor whose application was rejected), karim@lifeledger.test (user), admin@lifeledger.test (admin;
// uses SEED_ADMIN_PASSWORD instead when that is set, as it should be for the deployed database).
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { Bucket, PayMethod, TxSource } from "../src/generated/prisma/enums";
import { newsTopic } from "../src/server/engine/insights/rules";
import { MOCK_NEWS } from "../src/server/infra/news";
import { now } from "../src/server/core/time";
import { seedHelp } from "./seed-help";

export const DEMO_PASSWORD = "0000"; // demo accounts only: real passwords need 8+ characters with letters and numbers

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const tk = (taka: number) => BigInt(Math.round(taka * 100)); // taka → paisa
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)); // @db.Date value
const dhaka = (y: number, m: number, d: number, hour = 12, min = 0) => new Date(Date.UTC(y, m - 1, d, hour - 6, min)); // Dhaka time → UTC

async function main() {
  // Start clean (CASCADE also empties every table that points at these).
  await prisma.$executeRawUnsafe(
    `TRUNCATE "User", "Category", "Counsellor", "EmergencyContact", "ForumPost", "CalendarEvent", "BudgetTemplate", "FestivalTemplate", "PlatformSetting",
      "Household", "TaxYear", "InvestmentOption", "MfsFee", "LifeEventTemplate", "FxRate", "NewsArticle", "HelpArticle" CASCADE`,
  );

  // ── Reference data: categories with their default bucket ──
  const categoryRows: { name: string; kind: "INCOME" | "EXPENSE"; icon: string; bucket?: Bucket }[] = [
    { name: "Rent", kind: "EXPENSE", icon: "house", bucket: "ESSENTIALS" },
    { name: "Groceries", kind: "EXPENSE", icon: "shopping-cart", bucket: "ESSENTIALS" },
    { name: "Transport", kind: "EXPENSE", icon: "car", bucket: "ESSENTIALS" },
    { name: "Utilities", kind: "EXPENSE", icon: "wifi", bucket: "ESSENTIALS" },
    { name: "Mobile recharge", kind: "EXPENSE", icon: "smartphone", bucket: "ESSENTIALS" },
    { name: "Health", kind: "EXPENSE", icon: "heart-pulse", bucket: "ESSENTIALS" },
    { name: "Education", kind: "EXPENSE", icon: "graduation-cap", bucket: "ESSENTIALS" },
    { name: "Insurance", kind: "EXPENSE", icon: "shield-check", bucket: "ESSENTIALS" },
    { name: "Family support", kind: "EXPENSE", icon: "heart", bucket: "ESSENTIALS" },
    { name: "Eating out", kind: "EXPENSE", icon: "utensils", bucket: "DISCRETIONARY" },
    { name: "Clothing", kind: "EXPENSE", icon: "shirt", bucket: "DISCRETIONARY" },
    { name: "Entertainment", kind: "EXPENSE", icon: "clapperboard", bucket: "DISCRETIONARY" },
    { name: "Subscriptions", kind: "EXPENSE", icon: "tv", bucket: "DISCRETIONARY" },
    { name: "Shopping", kind: "EXPENSE", icon: "shopping-bag", bucket: "DISCRETIONARY" },
    { name: "Loan EMI", kind: "EXPENSE", icon: "landmark", bucket: "DEBT" },
    { name: "Transfer", kind: "EXPENSE", icon: "arrow-left-right", bucket: "SAVINGS" },
    { name: "Emergency fund", kind: "EXPENSE", icon: "shield", bucket: "SAVINGS" }, // the emergency-fund analyzer adds these up
    { name: "Goal contribution", kind: "EXPENSE", icon: "laptop", bucket: "GOALS" },
    { name: "Festival vault", kind: "EXPENSE", icon: "gift", bucket: "SAVINGS" }, // top-ups ring-fenced for the next festival
    { name: "Other", kind: "EXPENSE", icon: "circle-dashed", bucket: "DISCRETIONARY" },
    { name: "Freelance income", kind: "INCOME", icon: "briefcase" },
    { name: "Salary", kind: "INCOME", icon: "wallet" },
    { name: "Business income", kind: "INCOME", icon: "store" },
    { name: "Remittance", kind: "INCOME", icon: "globe" },
    { name: "Festival bonus", kind: "INCOME", icon: "gift" },
    { name: "Family support received", kind: "INCOME", icon: "hand-heart" },
    { name: "Interest & profit", kind: "INCOME", icon: "percent" }, // bank, DPS and savings-certificate profit (taxable)
    { name: "Rental income", kind: "INCOME", icon: "building" }, // rent received (taxable)
    { name: "Other income", kind: "INCOME", icon: "circle-plus" },
    // Dhar-Dena (peer money). Lending is a receivable and borrowed cash is not income, so the cash-flow analysis
    // and the insights engine treat these four separately.
    { name: "Money lent", kind: "EXPENSE", icon: "hand-coins", bucket: "SAVINGS" },
    { name: "IOU repayment", kind: "EXPENSE", icon: "coins", bucket: "DEBT" },
    { name: "Money borrowed", kind: "INCOME", icon: "arrow-down-left" },
    { name: "IOU repaid to me", kind: "INCOME", icon: "hand-coins" },
  ];
  await prisma.category.createMany({ data: categoryRows });
  const cat = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.name, c]));

  // ── Users ──
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const rafi = await prisma.user.create({
    data: { name: "Rafi Ahmed", email: "rafi@lifeledger.test", passwordHash, role: "USER", lifeStage: "Freelancer · Irregular income" },
  });
  const counsellorUser = await prisma.user.create({ data: { name: "MD Farhan", email: "counsellor@lifeledger.test", passwordHash, role: "COUNSELLOR" } });
  // On a public deployment "0000" would let anyone into the admin desk, so the live seed passes its own
  // admin password: SEED_ADMIN_PASSWORD="…" npx prisma db seed. Local and CI seeds keep the demo password.
  const adminHash = process.env.SEED_ADMIN_PASSWORD ? await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 10) : passwordHash;
  await prisma.user.create({ data: { name: "LifeLedger Admin", email: "admin@lifeledger.test", passwordHash: adminHash, role: "ADMIN" } });

  // ── Rafi's wallets (balances as of 9 Nov 2026 = ৳27,110) ──
  const walletRows = [
    { name: "Cash", type: "CASH" as const, label: "In hand", balance: tk(3450) },
    { name: "bKash", type: "MOBILE" as const, label: "Mobile wallet", mask: "458", balance: tk(9820) },
    { name: "Nagad", type: "MOBILE" as const, label: "Mobile wallet", mask: "902", balance: tk(1240) },
    { name: "DBBL Bank", type: "BANK" as const, label: "Current", mask: "4021", balance: tk(12600) },
  ];
  const w: Record<string, string> = {};
  for (const [i, row] of walletRows.entries()) {
    w[row.name] = (await prisma.wallet.create({ data: { ...row, userId: rafi.id, sortOrder: i } })).id;
  }

  // ── August–October history (the budget averages the last three months of real spending). Savings and goal
  // transfers are left out so the emergency fund (৳1,12,000) and the 30-day savings rate stay as on the screens.
  type Hist = [number, number, string, number, string, string, PayMethod, ("INCOME" | undefined)?];
  const history: Hist[] = [];
  const months: [number, { income: number[]; desco: number; groceries: number[]; transport: number[]; health: number; eat: number[]; clothing: number; fun: number; support: boolean }][] = [
    [8, { income: [20000, 9500, 15500], desco: 2600, groceries: [2100, 2100], transport: [700, 750], health: 650, eat: [1650, 1400], clothing: 1600, fun: 900, support: false }],
    [9, { income: [20000, 24800, 16400], desco: 2900, groceries: [2500, 2100], transport: [800, 900], health: 900, eat: [1900, 1600], clothing: 2200, fun: 1200, support: true }],
    [10, { income: [20000, 18600, 14200], desco: 2450, groceries: [2300, 2100], transport: [750, 800], health: 700, eat: [2050, 1500], clothing: 1800, fun: 1000, support: true }],
  ];
  for (const [m, x] of months) {
    history.push(
      [m, 1, "Dhaka Studio retainer", x.income[0], "Freelance income", "DBBL Bank", "BANK", "INCOME"],
      [m, 10, "Fiverr payout", x.income[1], "Freelance income", "DBBL Bank", "BANK", "INCOME"],
      [m, 22, "Upwork payout", x.income[2], "Freelance income", "DBBL Bank", "BANK", "INCOME"],
      [m, 1, "Rent", 18000, "Rent", "DBBL Bank", "BANK"],
      [m, 2, "Laptop EMI", 4500, "Loan EMI", "DBBL Bank", "BANK"],
      [m, 5, "Link3 Internet", 1200, "Utilities", "bKash", "BKASH"],
      [m, 10, "DESCO electricity", x.desco, "Utilities", "bKash", "BKASH"],
      [m, 12, "Titas gas", 1080, "Utilities", "bKash", "BKASH"],
      [m, 15, "WASA water", 650, "Utilities", "bKash", "BKASH"],
      [m, 18, "GP pack", 799, "Mobile recharge", "bKash", "BKASH"],
      [m, 20, "Netflix", 1100, "Subscriptions", "DBBL Bank", "CARD"],
      [m, 6, "Karwan Bazar groceries", x.groceries[0], "Groceries", "Cash", "CASH"],
      [m, 20, "Shwapno", x.groceries[1], "Groceries", "Cash", "CASH"],
      [m, 9, "Pathao rides", x.transport[0], "Transport", "bKash", "BKASH"],
      [m, 24, "Pathao rides", x.transport[1], "Transport", "bKash", "BKASH"],
      [m, 14, "Lazz Pharma medicine", x.health, "Health", "Cash", "CASH"],
      [m, 11, "Chillox", x.eat[0], "Eating out", "bKash", "BKASH"],
      [m, 26, "Foodpanda", x.eat[1], "Eating out", "bKash", "BKASH"],
      [m, 16, "Yellow", x.clothing, "Clothing", "DBBL Bank", "CARD"],
      [m, 27, "Star Cineplex", x.fun, "Entertainment", "bKash", "BKASH"],
    );
    if (x.support) history.push([m, 25, "Parents' support", 8000, "Family support", "bKash", "BKASH"]);
  }
  await prisma.transaction.createMany({
    data: history.map(([m, d, desc, amount, catName, wallet, method, type]) => {
      const at = dhaka(2026, m, d, 12);
      return {
        userId: rafi.id, walletId: w[wallet], type: type ?? "EXPENSE", amount: tk(amount), occurredAt: at, description: desc,
        categoryId: cat[catName].id, bucket: type ? null : cat[catName].bucket, method,
      };
    }),
  });

  // ── November transactions: income ৳57,400, spent ৳42,020 (Ess 24,180 · Disc 6,340 · Debt 4,500 · Sav 5,000 · Goals 2,000) ──
  type Row = { at: Date; desc: string; amount: number; type?: "INCOME"; cat: string; wallet: string; method: PayMethod; source?: TxSource; auto?: boolean; recurring?: boolean; key?: string };
  const rows: Row[] = [
    { at: dhaka(2026, 11, 1, 9), desc: "Dhaka Studio retainer", amount: 20000, type: "INCOME", cat: "Freelance income", wallet: "DBBL Bank", method: "BANK", source: "RECURRING", recurring: true },
    { at: dhaka(2026, 11, 1, 10), desc: "Rent", amount: 18000, cat: "Rent", wallet: "DBBL Bank", method: "BANK", source: "BILL", recurring: true, key: "rent" },
    { at: dhaka(2026, 11, 2, 11), desc: "Laptop EMI · October", amount: 4500, cat: "Loan EMI", wallet: "DBBL Bank", method: "BANK", recurring: true },
    { at: dhaka(2026, 11, 2, 13), desc: "Karwan Bazar groceries", amount: 1860, cat: "Groceries", wallet: "Cash", method: "CASH" },
    { at: dhaka(2026, 11, 2, 20), desc: "Star Cineplex", amount: 1200, cat: "Entertainment", wallet: "bKash", method: "BKASH" },
    { at: dhaka(2026, 11, 3, 9), desc: "Fiverr payout", amount: 12800, type: "INCOME", cat: "Freelance income", wallet: "DBBL Bank", method: "BANK" },
    { at: dhaka(2026, 11, 3, 18), desc: "Pathao", amount: 214, cat: "Transport", wallet: "bKash", method: "BKASH" },
    { at: dhaka(2026, 11, 4, 11), desc: "Lazz Pharma medicine", amount: 1150, cat: "Health", wallet: "Cash", method: "CASH" },
    { at: dhaka(2026, 11, 4, 18), desc: "Pathao", amount: 150, cat: "Transport", wallet: "bKash", method: "BKASH" },
    { at: dhaka(2026, 11, 4, 21), desc: "Chillox dinner", amount: 1650, cat: "Eating out", wallet: "bKash", method: "BKASH" },
    { at: dhaka(2026, 11, 5, 10), desc: "Laptop fund", amount: 2000, cat: "Goal contribution", wallet: "Nagad", method: "NAGAD", key: "laptopFund" },
    { at: dhaka(2026, 11, 5, 12), desc: "Link3 Internet", amount: 1200, cat: "Utilities", wallet: "bKash", method: "BKASH", source: "BILL", recurring: true, key: "internet" },
    { at: dhaka(2026, 11, 6, 17), desc: "Aarong", amount: 2850, cat: "Clothing", wallet: "DBBL Bank", method: "CARD" },
    { at: dhaka(2026, 11, 7, 9), desc: "Emergency fund", amount: 5000, cat: "Emergency fund", wallet: "DBBL Bank", method: "BANK", source: "RECURRING", recurring: true },
    { at: dhaka(2026, 11, 8, 13), desc: "Foodpanda", amount: 640, cat: "Eating out", wallet: "bKash", method: "BKASH" },
    { at: dhaka(2026, 11, 8, 16), desc: "Upwork payout", amount: 24600, type: "INCOME", cat: "Freelance income", wallet: "DBBL Bank", method: "BANK" },
    { at: dhaka(2026, 11, 9, 9), desc: "Shwapno", amount: 1420, cat: "Groceries", wallet: "Cash", method: "CASH" },
    { at: dhaka(2026, 11, 9, 10), desc: "Pathao", amount: 186, cat: "Transport", wallet: "bKash", method: "BKASH", auto: true },
  ];
  const txIds: Record<string, string> = {};
  for (const r of rows) {
    const category = cat[r.cat];
    const amount = tk(r.amount);
    const created = await prisma.transaction.create({
      data: {
        userId: rafi.id, walletId: w[r.wallet], type: r.type ?? "EXPENSE", amount, occurredAt: r.at, description: r.desc,
        categoryId: category.id, bucket: r.type === "INCOME" ? null : category.bucket, method: r.method,
        source: r.source ?? "MANUAL", autoCategorized: r.auto ?? false, recurring: r.recurring ?? false,
      },
    });
    if (r.key) txIds[r.key] = created.id;
  }

  // Rafi tagged "Pathao" as Transport twice (3 and 4 Nov), so the rule is learned and 9 Nov was automatic.
  await prisma.categoryRule.create({ data: { userId: rafi.id, keyword: "pathao", categoryId: cat["Transport"].id, hits: 2, status: "LEARNED" } });

  // Recurring entries: the retainer (next income on 1 Dec) and the emergency-fund auto-transfer.
  await prisma.recurringRule.createMany({
    data: [
      { userId: rafi.id, walletId: w["DBBL Bank"], categoryId: cat["Freelance income"].id, type: "INCOME", amount: tk(20000), description: "Dhaka Studio retainer", method: "BANK", dayOfMonth: 1, nextRunOn: day(2026, 12, 1) },
      { userId: rafi.id, walletId: w["DBBL Bank"], categoryId: cat["Emergency fund"].id, type: "EXPENSE", amount: tk(5000), description: "Emergency fund", method: "BANK", dayOfMonth: 7, nextRunOn: day(2026, 12, 7) },
    ],
  });

  // ── Bills (tracking started 1 Nov 2026). Unpaid before 1 Dec: ৳29,179 ──
  const billRows = [
    { key: "rent", name: "Rent", shortName: "Rent", amount: 18000, cat: "Rent", wallet: "DBBL Bank", dueDay: 1 },
    { key: "internet", name: "Link3 Internet", shortName: "Internet", amount: 1200, cat: "Utilities", wallet: "bKash", dueDay: 5 },
    { name: "Language course", shortName: "Course", amount: 2500, cat: "Education", wallet: "bKash", dueDay: 7 },
    { name: "DESCO electricity", shortName: "DESCO", amount: 2350, cat: "Utilities", wallet: "bKash", dueDay: 10 },
    { name: "Titas gas", shortName: "Titas Gas", amount: 1080, cat: "Utilities", wallet: "bKash", dueDay: 12 },
    { name: "Health insurance", shortName: "Insurance", amount: 3200, cat: "Insurance", wallet: "DBBL Bank", dueDay: 14, frequency: "QUARTERLY" as const, note: "Quarterly premium" },
    { name: "Laptop EMI", shortName: "Laptop EMI", amount: 4500, cat: "Loan EMI", wallet: "DBBL Bank", dueDay: 15, note: "Loan installment" },
    { name: "WASA water", shortName: "WASA", amount: 650, cat: "Utilities", wallet: "bKash", dueDay: 15 },
    { name: "GP pack", shortName: "GP pack", amount: 799, cat: "Mobile recharge", wallet: "bKash", dueDay: 18 },
    { name: "Netflix", shortName: "Netflix", amount: 1100, cat: "Subscriptions", wallet: "DBBL Bank", dueDay: 20 },
    { name: "Parents' support", shortName: "Parents", amount: 8000, cat: "Family support", wallet: "bKash", dueDay: 25 },
    { name: "DPS", shortName: "DPS", amount: 5000, cat: "Transfer", wallet: "DBBL Bank", dueDay: 28 },
  ];
  const link = await prisma.calendarLink.create({
    data: { userId: rafi.id, mode: "mock", accountEmail: "rafi@lifeledger.test", lastSyncedAt: dhaka(2026, 11, 9, 8) },
  });
  const reminders = [{ method: "popup", minutes: link.popupMinutes }, { method: "email", minutes: link.emailMinutes }];
  for (const [i, b] of billRows.entries()) {
    const frequency = b.frequency ?? "MONTHLY";
    const startOn = day(2026, 11, b.dueDay);
    const externalId = `mock_seed_bill_${i + 1}`;
    await prisma.calendarEvent.create({
      data: { userId: rafi.id, externalId, title: `${b.name} · ৳${b.amount.toLocaleString("en-IN")}`, startsOn: startOn, recurrence: frequency === "QUARTERLY" ? "RRULE:FREQ=MONTHLY;INTERVAL=3" : "RRULE:FREQ=MONTHLY;INTERVAL=1", reminders },
    });
    const bill = await prisma.bill.create({
      data: {
        userId: rafi.id, name: b.name, shortName: b.shortName, amount: tk(b.amount), frequency, dueDay: b.dueDay, startOn,
        walletId: w[b.wallet], categoryId: cat[b.cat].id, note: b.note, calendarEventId: externalId,
      },
    });
    if (b.key) {
      await prisma.billPayment.create({ data: { billId: bill.id, dueOn: startOn, paidAt: dhaka(2026, 11, b.dueDay, 12), amount: tk(b.amount), transactionId: txIds[b.key] } });
    }
  }

  // ── Big-event countdown: ৳12,000 wedding on Fri 27 Nov, saving started 23 Oct ──
  await prisma.calendarEvent.create({
    data: { userId: rafi.id, externalId: "mock_seed_event_1", title: "Cousin's wedding · big event", startsOn: day(2026, 11, 27), reminders },
  });
  await prisma.bigEvent.create({
    data: {
      userId: rafi.id, name: "Cousin's wedding", shortName: "Wedding", details: "gift, clothes, travel", eventOn: day(2026, 11, 27),
      planStart: day(2026, 10, 23), target: tk(12000), saved: tk(4500), reminderDays: [30, 7], calendarEventId: "mock_seed_event_1",
    },
  });

  // ── Mim (student) — a second user, to show every API only returns the caller's own data ──
  const mim = await prisma.user.create({ data: { name: "Mim Rahman", email: "mim@lifeledger.test", passwordHash, role: "USER", lifeStage: "Student · First-time earner" } });
  const mimCash = await prisma.wallet.create({ data: { userId: mim.id, name: "Cash", type: "CASH", label: "In hand", balance: tk(1200) } });
  await prisma.transaction.create({
    data: { userId: mim.id, walletId: mimCash.id, type: "INCOME", amount: tk(6000), occurredAt: dhaka(2026, 11, 2), description: "Tuition fee from student", categoryId: cat["Other income"].id, method: "CASH" },
  });

  await seedOtherMembers(rafi.id, counsellorUser.id, mim.id, passwordHash);

  // ── Member 1 · Farhan — ML: the 1,200-household training dataset, then the first training run ──
  const ml = await import("../src/server/modules/ml/service");
  const dataset = await ml.rebuildDataset();
  const trained = await ml.train();
  console.log(`ML dataset: ${dataset.households} households, ${dataset.months} months · ` + trained.models.map((m) => `${m.name} (${m.rows} rows)`).join(", "));

  await seedModule3(rafi.id, w, cat, txIds, passwordHash);
  await seedHelp(prisma, now());
  console.log(`Seeded. Log in as rafi@lifeledger.test / ${DEMO_PASSWORD}`);
}

// ─────────────── Seed data for Members 2–4 (same persona, same numbers as the Figma screens) ───────────────
async function seedOtherMembers(userId: string, counsellorUserId: string, mimId: string, passwordHash: string) {
  // Member 2 · Nafis — assessment v2 (final, before the parents were added) and v3 (draft, step 2)
  const answers = {
    income: { type: "FREELANCE", lowestMonth: 45000, typicalMonth: 57400 },
    household: { marital: "Single", parents: 2, children: 0, siblings: 0, monthlySupport: 8000, sharesHousehold: false },
    housing: { type: "RENT", rent: 18000, city: "Dhaka" },
    obligations: { essentials: 25000, utilities: 3000, other: 0 },
    savings: { emergencyFund: 112000, wallets: 27110, dps: 100000, gold: 145000, other: 0 },
    debts: [{ name: "Laptop loan", balance: 36000, ratePct: 14, emi: 4500 }],
    goals: [{ name: "Laptop upgrade", amount: 80000, by: "2027-12" }],
  };
  const v2 = { ...answers, household: { ...answers.household, parents: 0, monthlySupport: 0 }, savings: { ...answers.savings, emergencyFund: 80000 } };
  await prisma.assessmentSnapshot.create({
    data: { userId, version: 2, status: "final", step: 7, answers: v2, lifeStage: "Freelancer · Irregular income", lifeStageDetail: "Single · rents in Dhaka", createdAt: dhaka(2026, 8, 12), submittedAt: dhaka(2026, 8, 12) },
  });
  await prisma.assessmentSnapshot.create({
    data: {
      userId, version: 3, status: "draft", step: 2, answers, lifeStage: "Freelancer · Irregular income", lifeStageDetail: "Single · supports 2 parents · rents in Dhaka",
      reEvalNote: "Re-evaluated just now: dependents 0 → 2, so your emergency target moved from 6 to 8 months.",
    },
  });

  // Member 2 · Nafis — life-stage budget templates (admin reference data): % of the safe baseline for
  // groceries / transport when there is no spending history, the savings cap, and the discretionary split.
  const templates: [string, number, number, number, number, number, number][] = [
    ["Freelancer", 12, 4, 15, 50, 30, 20], ["Student", 15, 6, 10, 40, 30, 30], ["First-time earner", 12, 6, 15, 40, 30, 30],
    ["Young professional", 10, 5, 20, 40, 35, 25], ["Newly married", 14, 5, 15, 35, 30, 35], ["Family with dependents", 18, 5, 10, 30, 30, 40],
  ];
  await prisma.budgetTemplate.createMany({
    data: templates.map(([lifeStage, groceriesPct, transportPct, savingsCapPct, eatingOutShare, shoppingShare, funShare]) => ({ lifeStage, groceriesPct, transportPct, savingsCapPct, eatingOutShare, shoppingShare, funShare })),
  });
  // Festival cost templates by size (shares add up to 100%). Keywords in a festival's name pick the recommended size;
  // budgetPct = typical cost as a share of one month's safe baseline. Same rows as migration 20261216130000.
  const festivalTemplates: [string, string, number, string[], [string, number, string][]][] = [
    ["Small", "A day at home: food, a few gifts", 10,
      ["birthday", "anniversary", "iftar", "milad", "shab", "new year", "valentine", "mother", "father", "graduation", "housewarming", "picnic", "party", "saraswati", "lakshmi", "kali", "purnima"],
      [["Food & treats", 45, "ink"], ["Gifts", 35, "blue"], ["Other", 20, "violet"]]],
    ["Moderate", "New clothes, guests and outings in town", 30,
      ["boishakh", "pohela", "christmas", "diwali", "holi", "easter", "thanksgiving", "victory", "independence", "ekushe", "nobanno", "chaand raat", "aqiqah", "engagement", "holud", "reunion"],
      [["Clothes & shopping", 35, "ink"], ["Food & hosting", 30, "blue"], ["Gifts & giving", 20, "violet"], ["Outings", 15, "amber"]]],
    ["Big", "Travel home, shopping for the family, salami or a sacrifice", 60,
      ["eid", "qurbani", "durga", "wedding", "biye", "hajj", "umrah", "puja vacation", "family trip"],
      [["Shopping", 35, "ink"], ["Travel", 25, "blue"], ["Gifts & salami", 25, "violet"], ["Food & hosting", 15, "amber"]]],
  ];
  await prisma.festivalTemplate.createMany({
    data: festivalTemplates.map(([name, description, budgetPct, keywords, parts], sortOrder) => ({
      id: `festival-size-${name.toLowerCase()}`, name, description, budgetPct, keywords, sortOrder,
      components: parts.map(([label, percent, color]) => ({ label, percent, color })),
    })),
  });

  // November budget (planned as on the screen). "Spent" is never stored: it is read from November's transactions.
  const budget = await prisma.budget.create({ data: { userId, month: "2026-11", template: "Freelancer", safeBaseline: tk(45000), expectedIncome: tk(57400), createdAt: dhaka(2026, 11, 1, 8) } });
  const lines: [number, string, string, string, string | null, number, boolean][] = [
    [1, "Fixed obligations", "Rent", "house", "Rent", 18000, true],
    [1, "Fixed obligations", "Parents' support", "heart", "Family support", 8000, true],
    [2, "Essentials", "Groceries", "shopping-cart", "Groceries", 6000, false],
    [2, "Essentials", "Utilities & internet", "wifi", "Utilities", 5300, true],
    [2, "Essentials", "Transport", "car", "Transport", 2000, false],
    [3, "Emergency savings", "Emergency fund", "shield", "Emergency fund", 5000, false],
    [4, "Debt payments", "Laptop EMI", "laptop", "Loan EMI", 4500, true],
    [5, "Goals", "Laptop fund", "target", "Goal contribution", 2000, false],
    [6, "Discretionary", "Eating out", "utensils", "Eating out", 3000, false],
    [6, "Discretionary", "Shopping", "shirt", "Clothing", 2000, false],
    [6, "Discretionary", "Family dinner & outings", "heart", "Entertainment", 1500, true],
  ];
  await prisma.budgetLine.createMany({
    data: lines.map(([groupNo, groupName, name, icon, categoryName, planned, locked], i) => ({ budgetId: budget.id, groupNo, groupName, name, icon, categoryName, planned: tk(planned), locked, sortOrder: i })),
  });
  // Eid-ul-Fitr vault: ৳18,000 already set aside when the plan was made (bonuses and top-ups are added from the tracker).
  await prisma.festival.create({
    data: {
      userId, name: "Eid-ul-Fitr", date: day(2027, 3, 10), openingVault: tk(18000), template: "Big", createdAt: dhaka(2026, 10, 1),
      shares: [{ label: "Shopping", percent: 40, color: "ink" }, { label: "Travel", percent: 25, color: "blue" }, { label: "Salami/Eidi", percent: 25, color: "violet" }, { label: "Gifts", percent: 10, color: "amber" }],
    },
  });

  // Member 3 · Taufiqur — the fund's opening balance (৳1,07,000 before tracking began; + the ৳5,000
  // "Emergency fund" transfer on 7 Nov = ৳1,12,000). Every other input comes from the assessment and the tracker.
  await prisma.emergencyFundProfile.create({ data: { userId, openingBalance: tk(107000) } });
  // Monthly resilience history; November is calculated live (65), so October 62 shows "+3 since last month".
  const scores: [string, number, number, number, number, number][] = [
    ["2026-06", 52, 150, 140, 160, 75], ["2026-07", 55, 160, 150, 170, 75], ["2026-08", 54, 160, 145, 165, 75],
    ["2026-09", 58, 170, 160, 180, 75], ["2026-10", 62, 178, 170, 190, 75],
  ];
  await prisma.resilienceSnapshot.createMany({
    data: scores.map(([month, score, runwayX10, savingsX10, dtiX10, stabilityX10]) => ({ userId, month, score, runwayX10, savingsX10, dtiX10, stabilityX10 })),
  });
  await prisma.shockScenario.create({
    data: {
      userId, name: "Scenario A · combined", title: "Contract ends + hospital bill",
      shocks: [{ type: "JOB_LOSS", startMonth: 1, months: 4, severance: 30000 }, { type: "MEDICAL", month: 3, bill: 80000, insurancePct: 40 }],
    },
  });
  await prisma.shockScenario.create({
    data: { userId, name: "Scenario B · income cut", title: "Clients pay 40% less for 6 months", shocks: [{ type: "INCOME_CUT", startMonth: 1, months: 6, percent: 40 }] },
  });

  // ── Member 4 · Shifat — counsellors, weekly availability, leave, bookings, reviews, help directory, forum ──
  const karim = await prisma.user.create({ data: { name: "Karim Hossain", email: "karim@lifeledger.test", passwordHash, role: "USER", lifeStage: "Family · Children · Rents" } });
  const spammer = await prisma.user.create({ data: { name: "Quick Earn BD", email: "promo@lifeledger.test", passwordHash, role: "USER" } });
  const sadia = await prisma.user.create({ data: { name: "Sadia Islam", email: "sadia@lifeledger.test", phone: "01711000000", passwordHash, role: "COUNSELLOR" } });

  // Weekly availability: [weekday (0 = Sunday), "HH:MM"]. Slots for the next 14 days are created from these.
  type Seeded = { name: string; initials: string; tone: string; credential: string; experienceYears: number; about: string; specializations: string[]; languages: string[]; ratingX10: number; reviews: number; fee: bigint; userId?: string; weekly: [number, string][] };
  const counsellors: Seeded[] = [
    {
      name: "MD Farhan", initials: "MF", tone: "blue", credential: "FCA · Chartered Accountant", experienceYears: 12, userId: counsellorUserId,
      about: "Chartered accountant who works with freelancers and remote workers on irregular income, taxes on foreign earnings and building a safety net.",
      specializations: ["Freelancer finances", "Tax & investment"], languages: ["Bangla", "English"], ratingX10: 49, reviews: 128, fee: tk(1500),
      weekly: [[2, "10:00"], [2, "11:30"], [2, "15:00"], [2, "17:00"], [2, "19:00"], [2, "20:30"], [3, "19:00"], [4, "19:00"], [5, "10:00"], [6, "11:00"], [0, "17:00"]],
    },
    {
      name: "Nusrat Jahan", initials: "NJ", tone: "green", credential: "Ex-bank officer · loans & recovery", experienceYears: 15,
      about: "Spent 15 years in a commercial bank's recovery desk. Helps people talk to lenders, reschedule loans and get out of app-loan traps.",
      specializations: ["Debt & rescheduling", "Budgeting"], languages: ["Bangla"], ratingX10: 48, reviews: 203, fee: tk(1000),
      weekly: [[1, "20:30"], [2, "19:00"], [4, "20:30"], [6, "10:00"]],
    },
    {
      name: "Tanvir Hasan", initials: "TH", tone: "amber", credential: "CFP · Certified Financial Planner", experienceYears: 8,
      about: "Plans for families: school fees, supporting parents, insurance and saving for big events like weddings and Hajj.",
      specializations: ["Family planning", "Budgeting"], languages: ["Bangla", "English"], ratingX10: 47, reviews: 86, fee: tk(1200),
      weekly: [[3, "18:00"], [4, "18:00"], [0, "18:00"]],
    },
    {
      name: "Imran Chowdhury", initials: "IC", tone: "violet", credential: "CFA · Investment adviser", experienceYears: 10,
      about: "Sanchaypatra, DPS, FDRs, mutual funds and retirement plans explained in plain language — no products to sell.",
      specializations: ["Tax & investment", "Retirement"], languages: ["English", "Bangla"], ratingX10: 46, reviews: 54, fee: tk(2000),
      weekly: [[5, "11:00"], [6, "16:00"]],
    },
  ];
  const ids: string[] = [];
  for (const [i, { weekly, ...c }] of counsellors.entries()) {
    const row = await prisma.counsellor.create({ data: { ...c, status: "APPROVED", sortOrder: i, createdAt: dhaka(2026, 1, 10 + i) } });
    await prisma.availabilityRule.createMany({ data: weekly.map(([weekday, time]) => ({ counsellorId: row.id, weekday, time })) });
    ids.push(row.id);
  }
  // MD Farhan is on leave on Fri 13 Nov (the booking panel greys it out).
  await prisma.counsellorLeave.create({ data: { counsellorId: ids[0], day: day(2026, 11, 13) } });
  // An applicant waiting for the admin to check her credentials.
  await prisma.counsellor.create({
    data: {
      userId: sadia.id, name: "Sadia Islam", initials: "SI", tone: "green", credential: "Microfinance officer · BRAC", experienceYears: 6, status: "PENDING", sortOrder: 4, createdAt: dhaka(2026, 11, 7, 15),
      about: "Six years helping women entrepreneurs and families manage microloans and weekly installments.",
      specializations: ["Debt & rescheduling", "Budgeting"], languages: ["Bangla"], fee: tk(800),
      availability: { create: [{ weekday: 1, time: "18:00" }, { weekday: 3, time: "18:00" }] },
    },
  });
  // An applicant the admin turned down: his desk shows the red "not approved" banner with the admin's reason.
  const jahid = await prisma.user.create({ data: { name: "Jahid Hasan", email: "jahid@lifeledger.test", passwordHash, role: "COUNSELLOR" } });
  await prisma.counsellor.create({
    data: {
      userId: jahid.id, name: "Jahid Hasan", initials: "JH", tone: "amber", credential: "Insurance agent", experienceYears: 2, status: "REJECTED", sortOrder: 5, createdAt: dhaka(2026, 11, 2, 11),
      reviewNote: "No recognised finance qualification yet, and the certificate number could not be verified",
      about: "Helps families pick life and health insurance policies.",
      specializations: ["Family planning"], languages: ["Bangla"], fee: tk(500),
    },
  });

  // Tue 10 Nov: Mim's pending request at 10:00 and Karim's accepted one at 3 PM, so those slots show "Unavailable".
  const booked = async (who: string, counsellor: number, at: Date, topic: string, note: string, status: string, steps: string[]) => {
    const s = await prisma.counsellorSlot.create({ data: { counsellorId: ids[counsellor], startsAt: at, status: "BOOKED" } });
    return prisma.booking.create({
      data: {
        userId: who, counsellorId: ids[counsellor], slotId: s.id, startsAt: at, minutes: 45, topic, note, fee: tk(1500), status,
        events: steps.map((step, i) => ({ step, at: dhaka(2026, 11, 8, 20, i * 20).toISOString() })),
      },
    });
  };
  await booked(mimId, 0, dhaka(2026, 11, 10, 10), "Freelancer finances", "First Upwork contract — how much tax should I keep aside?", "PENDING", ["Requested"]);
  await booked(karim.id, 0, dhaka(2026, 11, 10, 15), "Tax & investment", "Should I move my DPS into Sanchaypatra?", "AWAITING_PAYMENT", ["Requested", "Accepted"]);

  // Earlier reviews (shown on each profile). The stored average already includes them.
  const reviews: [string, number, number, string, string, number][] = [
    [karim.id, 0, 5, "Tax & investment", "Explained my tax return line by line and found a rebate I had missed.", 20],
    [mimId, 0, 5, "Freelancer finances", "Very practical — I now keep a buffer account for slow months.", 12],
    [karim.id, 1, 5, "Debt & rescheduling", "She wrote the letter to my bank with me. They lowered my EMI.", 18],
    [mimId, 2, 4, "Budgeting", "Good plan for my tuition income, a bit rushed at the end.", 6],
    [karim.id, 3, 5, "Retirement", "Clear comparison of DPS, FDR and Sanchaypatra for my age.", 2],
  ];
  // Platform commission (admin setting) taken from each consultation fee.
  await prisma.platformSetting.create({ data: { key: "commissionPct", value: "10" } });
  // A validated SSLCommerz payment for a seeded session (feeds receipts and the counsellor's earnings page).
  const paid = (who: string, bookingId: string, tranId: string, amount: bigint, at: Date) =>
    prisma.payment.create({
      data: { userId: who, bookingId, tranId, amount, method: "BKASH", status: "VALID", valId: `mock_${tranId}_BKASH`, bankTranId: `mock_bank_${tranId}`, cardType: "BKASH-BKash", commissionPct: 10, validatedAt: at, createdAt: at },
    });
  for (const [who, c, rating, topic, review, d] of reviews) {
    const b = await prisma.booking.create({
      data: {
        userId: who, counsellorId: ids[c], startsAt: dhaka(2026, 10, d, 19), minutes: 45, topic, fee: counsellors[c].fee, status: "COMPLETED", rating, review,
        events: [{ step: "Completed", at: dhaka(2026, 10, d, 19, 45).toISOString() }],
      },
    });
    await paid(who, b.id, `LLSEEDREV${c}${d}`, counsellors[c].fee, dhaka(2026, 10, d - 1, 20));
  }

  // Mon 9 Nov 10:00 (= "now" in the demo): Karim's paid session is in its call window, so the counsellor
  // can press Start call (only they can). The Meet room is made then — from their Google Calendar if connected.
  const live = await booked(karim.id, 0, dhaka(2026, 11, 9, 10), "Debt & rescheduling", "Two loans and school fees — which do I pay first?", "CONFIRMED", ["Requested", "Accepted", "Paid ৳1,500", "Confirmed"]);
  await paid(karim.id, live.id, "LLSEED2611091000", tk(1500), dhaka(2026, 11, 8, 21));
  await prisma.booking.update({ where: { id: live.id }, data: { calendarEventId: "mock_meet_seed0002" } });
  await prisma.calendarEvent.createMany({
    data: [
      { userId: counsellorUserId, externalId: "mock_meet_seed0002", title: "LifeLedger session · MD Farhan · Debt & rescheduling", startsOn: day(2026, 11, 9), reminders: [{ method: "popup", minutes: 1440 }] },
      { userId: karim.id, externalId: "mock_meet_seed0002_guest", title: "LifeLedger session · MD Farhan · Debt & rescheduling", startsOn: day(2026, 11, 9), reminders: [{ method: "popup", minutes: 1440 }] },
    ],
  });

  // A completed earlier session with its action plan, follow-up and consent grant (the Sessions screen). Not rated yet.
  const pastSlot = await prisma.counsellorSlot.create({ data: { counsellorId: ids[0], startsAt: dhaka(2026, 11, 2, 19), status: "BOOKED" } });
  const booking = await prisma.booking.create({
    data: {
      userId, counsellorId: ids[0], slotId: pastSlot.id, startsAt: dhaka(2026, 11, 2, 19), minutes: 45, topic: "Freelancer finances — lean months",
      note: "I earn BDT 45–80k a month from Upwork and support my parents. I'd like a plan for lean months.", fee: tk(1500), status: "COMPLETED",
      events: [
        { step: "Requested", at: dhaka(2026, 10, 31, 21, 14).toISOString() }, { step: "Accepted", at: dhaka(2026, 10, 31, 22, 2).toISOString() },
        { step: "Paid ৳1,500", at: dhaka(2026, 11, 1, 9, 30).toISOString(), detail: "bKash via SSLCommerz · validated" },
        { step: "Confirmed", at: dhaka(2026, 11, 1, 9, 31).toISOString(), detail: "Meet link + both calendars" }, { step: "Completed", at: dhaka(2026, 11, 2, 19, 45).toISOString() },
      ],
      calendarEventId: "mock_meet_seed0001", callStartedAt: dhaka(2026, 11, 2, 19), // held; no made-up Meet link in the data
      privateNotes: "Income swings 45–80k. Parents' support is non-negotiable. Wants an FDR once the fund passes 2L. Check dining out next time.",
    },
  });
  await paid(userId, booking.id, "LLSEED2611082206", tk(1500), dhaka(2026, 11, 1, 9, 30));
  // The Meet event in both calendars (Rafi's and the counsellor's).
  await prisma.calendarEvent.createMany({
    data: [
      { userId, externalId: "mock_meet_seed0001", title: "LifeLedger session · MD Farhan · Freelancer finances", startsOn: day(2026, 11, 2), reminders: [{ method: "popup", minutes: 1440 }] },
      { userId: counsellorUserId, externalId: "mock_meet_seed0001_guest", title: "LifeLedger session · MD Farhan · Freelancer finances", startsOn: day(2026, 11, 2), reminders: [{ method: "popup", minutes: 1440 }] },
    ],
  });
  await prisma.actionTask.createMany({
    data: [
      { bookingId: booking.id, title: "Auto-transfer ৳7,350 to the emergency fund on every payout", dueOn: day(2026, 11, 5), doneOn: day(2026, 11, 5), progress: 100, progressLabel: "Done", sortOrder: 1 },
      { bookingId: booking.id, title: "Budget from a ৳45,000 safe baseline", dueOn: day(2026, 11, 4), doneOn: day(2026, 11, 4), progress: 100, progressLabel: "Done", sortOrder: 2 },
      { bookingId: booking.id, title: "Reduce dining out to ৳3,000 a month", dueOn: day(2026, 11, 30), progress: 60, progressLabel: "৳1,800 of ৳3,000 used", sortOrder: 3 },
      { bookingId: booking.id, title: "Keep a 3-month client pipeline sheet", dueOn: day(2026, 12, 15), progress: 33, progressLabel: "1 of 3 months logged", sortOrder: 4 },
      { bookingId: booking.id, title: "Open a 1-year FDR for idle cash above ৳2,00,000", dueOn: day(2027, 1, 31), progress: 0, progressLabel: "Not started", sortOrder: 5 },
    ],
  });
  // The paid follow-up the counsellor proposed: Tue 1 Dec, 7 PM, 30 min, ৳1,200 — awaiting Rafi's payment.
  const followSlot = await prisma.counsellorSlot.create({ data: { counsellorId: ids[0], startsAt: dhaka(2026, 12, 1, 19), status: "BOOKED" } });
  await prisma.booking.create({
    data: {
      userId, counsellorId: ids[0], slotId: followSlot.id, followUpOfId: booking.id, startsAt: dhaka(2026, 12, 1, 19), minutes: 30, topic: "Freelancer finances — lean months",
      note: "Review November results and set up the FDR.", fee: tk(1200), status: "AWAITING_PAYMENT",
      events: [{ step: "Follow-up proposed", at: dhaka(2026, 11, 2, 19, 50).toISOString(), detail: "Review November results and set up the FDR." }],
    },
  });
  // Rafi's consent: cash-flow, budget, debts and emergency fund (not simulations) until 15 Nov; viewed 3 times.
  const grant = await prisma.shareGrant.create({
    data: {
      userId, counsellorId: ids[0], bookingId: booking.id, expiresAt: dhaka(2026, 11, 15, 23, 59), cashflow: true, budget: true, debts: true, emergencyFund: true, simulations: false,
      views: 3, lastViewedAt: dhaka(2026, 11, 2, 18, 52), createdAt: dhaka(2026, 11, 1, 9, 40),
    },
  });
  const shared = ["cashflow", "budget", "debts", "emergencyFund"];
  await prisma.accessLog.createMany({
    data: [dhaka(2026, 11, 1, 21, 10), dhaka(2026, 11, 2, 9, 15), dhaka(2026, 11, 2, 18, 52)].map((viewedAt) => ({ grantId: grant.id, counsellorId: ids[0], sections: shared, viewedAt })),
  });

  // Emergency Help Directory (maintained by the admin). {name}, {loans} and {emi} are filled in per user.
  const rescheduleLetter = [
    "To", "The Branch Manager", "[Bank / lender name and branch]", "",
    "Subject: Request to reschedule my loan repayment", "",
    "Dear Sir/Madam,", "",
    "I am {name}, a borrower with your institution for {loans}. My income has dropped for reasons outside my control, and I am finding it difficult to pay my current monthly installment of {emi}.", "",
    "I want to keep repaying in full. I request you to reschedule the loan — by lowering the monthly installment and extending the term, or by allowing a short grace period — under the applicable Bangladesh Bank rescheduling guidelines.", "",
    "I can share my income and expense records if needed. Thank you for your consideration.", "",
    "Sincerely,", "{name}", "Date: ____________",
  ].join("\n");
  await prisma.emergencyContact.createMany({
    data: [
      { type: "MEDICAL", title: "999", subtitle: "Medical · police · fire", action: "Call 999 (free, 24/7) for an ambulance, the police or the fire service.", phone: "999", icon: "phone", sortOrder: 1 },
      { type: "MEDICAL", title: "Nearby hospitals", subtitle: "Emergency departments near you", action: "Go to the nearest hospital emergency department. Carry your NID, any insurance card and your regular medicines.", link: "https://www.google.com/maps/search/hospital+emergency+near+me", icon: "heart-pulse", sortOrder: 2 },
      { type: "LEGAL", title: "16430", subtitle: "Govt. legal aid", action: "Call 16430 (toll-free, National Legal Aid Services Organisation) for free legal advice on harassment, fraud or disputes.", phone: "16430", link: "https://nlaso.gov.bd", icon: "scale", sortOrder: 3 },
      { type: "DEBT", title: "Bank letter", subtitle: "Request rescheduling", action: "Call your bank or lender first, then send this written request so it is on record. Ask for a lower installment or a longer term — not a new loan.", template: rescheduleLetter, icon: "landmark", sortOrder: 4 },
      { type: "INSURANCE", title: "Insurance", subtitle: "Claim steps", action: "1. Tell your insurer as soon as possible (the number is on your policy).\n2. Keep every bill, prescription and the discharge certificate.\n3. Submit the claim form with copies of your NID and the policy.\n4. If the claim is delayed, complain in writing to IDRA.", link: "https://idra.org.bd", icon: "shield", sortOrder: 5 },
      { type: "JOB_LOSS", title: "Employer & PF", subtitle: "After a job loss", action: "Ask HR in writing for your final pay, leave encashment, any service benefit and your full provident-fund balance (your share and the employer's).", icon: "briefcase", sortOrder: 6 },
    ],
  });

  // Community forum (boards: Budgeting, Debt, Eid planning, Freelancing, Investing).
  const ago = (d: number, h = 12) => dhaka(2026, 11, d, h);
  const post = async (userId: string, board: string, title: string, body: string, anonymous: boolean, upvotes: number, at: Date) =>
    (await prisma.forumPost.create({ data: { userId, board, title, body, anonymous, upvotes, createdAt: at } })).id;
  const reply = (postId: string, userId: string, authorName: string, body: string, upvotes: number, at: Date, verified = false, accepted = false) =>
    prisma.forumReply.create({ data: { postId, userId, authorName, body, upvotes, createdAt: at, verified, accepted } });

  const upwork = await post(userId, "Freelancing", "How do I budget when Upwork pays irregularly?", "Some months I get 80k, some months 40k. How should I plan rent and my parents' support?", true, 32, ago(3, 21));
  await reply(upwork, counsellorUserId, "MD Farhan", "Budget on your lowest month (the safe baseline) and move anything above it into a buffer account the day it arrives. Pay rent and your parents from the baseline only.", 21, ago(4, 9), true, true);
  await reply(upwork, mimId, "Mim", "I keep two bKash numbers — one for spending, one I never touch. Simple but it works.", 4, ago(4, 13));
  await reply(upwork, karim.id, "Karim", "Also keep a list of your clients' payment dates. Mine always pay late in December.", 2, ago(5, 10));

  const eid = await post(karim.id, "Eid planning", "Is a separate Eid savings account worth it?", "Every Eid I overspend and January is painful. Does a separate account actually help?", false, 12, ago(5, 20));
  await reply(eid, mimId, "Mim", "Yes! Put the bonus there the day it comes and decide the Salami amounts before you go shopping.", 3, ago(6, 11));

  const app = await post(mimId, "Debt", "A loan app keeps adding fees — can I pay it off early?", "I borrowed 5,000 and they now want 7,400. Can I just pay the principal and close it?", true, 9, ago(6, 22));
  await reply(app, counsellorUserId, "MD Farhan", "Ask for the full payoff amount in writing and pay through a traceable channel. If the charges were never disclosed, you can complain to Bangladesh Bank's customer service desk.", 6, ago(7, 10), true);

  await post(karim.id, "Budgeting", "Grocery budget for a family of four in Mirpur?", "We spend about 14,000 a month on groceries. Is that normal? Where do people usually save?", true, 7, ago(7, 19));

  const sanchay = await post(userId, "Investing", "Sanchaypatra or DPS for 2 lakh?", "I will have about 2 lakh above my emergency fund next year. Which is better for a freelancer?", false, 5, ago(8, 9));
  await reply(sanchay, counsellorUserId, "MD Farhan", "Keep the emergency fund liquid first. For money you won't touch for 3–5 years, compare the after-tax return: Sanchaypatra usually beats a DPS, but check the purchase limit and that you have a TIN.", 8, ago(8, 12), true);
  await reply(sanchay, karim.id, "Karim", "I split mine: half in a 5-year Sanchaypatra, half in an FDR I can break if I need to.", 2, ago(8, 15));

  const spam = await post(spammer.id, "Budgeting", "Earn ৳5,000 a day from home — message me now", "Guaranteed income, just send a ৳500 registration fee to my bKash.", false, 0, ago(8, 23));
  await prisma.forumReport.createMany({
    data: [
      { postId: spam, userId, reason: "Looks like a scam asking for a registration fee." },
      { postId: spam, userId: mimId, reason: "Spam — asking people to send money." },
    ],
  });
}

// ─────────────── Module 3 (all members). Nothing here changes Rafi's November figures, wallets or fund. ───────────────
type CategoryRow = { id: string; bucket: Bucket | null };
async function seedModule3(userId: string, w: Record<string, string>, cat: Record<string, CategoryRow>, txIds: Record<string, string>, passwordHash: string) {
  /** One tracker row written directly (the seed never changes the stored wallet balances of 9 Nov). */
  async function tx(who: string, walletId: string, type: "INCOME" | "EXPENSE", taka: number, at: Date, desc: string, catName: string, method: PayMethod, note?: string) {
    const amount = tk(taka);
    const category = cat[catName];
    const row = await prisma.transaction.create({
      data: {
        userId: who, walletId, type, amount, occurredAt: at, description: desc, note, categoryId: category.id, bucket: type === "INCOME" ? null : category.bucket,
        method,
      },
    });
    return row.id;
  }
  /** The id of a history row (Aug–Oct rows were written with createMany). */
  const historyTx = async (desc: string, at: Date) => (await prisma.transaction.findFirstOrThrow({ where: { userId, description: desc, occurredAt: at } })).id;

  // ── Member 1 · Farhan — Debt Manager: the laptop loan (৳36,000 left at 14%, ৳4,500 a month), paid via its calendar bill ──
  const emiBill = await prisma.bill.findFirstOrThrow({ where: { userId, name: "Laptop EMI" } });
  await prisma.debt.create({
    data: {
      userId, name: "Laptop loan", kind: "PERSONAL_LOAN", lender: "BRAC Bank", principal: tk(50000), openingBalance: tk(36000), rateBps: 1400,
      installment: tk(4500), tenureMonths: 12, startOn: day(2026, 8, 15), billId: emiBill.id, createdAt: dhaka(2026, 10, 20),
    },
  });

  // Dhar-Dena ledger. Loans with a wallet are tracker rows dated before the 30-day window, so the savings rate is unchanged.
  const contact = (name: string, relation: string, phone?: string, at = dhaka(2026, 6, 1)) => prisma.iouContact.create({ data: { userId, name, relation, phone, createdAt: at } });
  const sumon = await contact("Sumon", "FRIEND", "01712345678");
  const tanvir = await contact("Tanvir", "COLLEAGUE", "01819876543");
  const arif = await contact("Arif", "COLLEAGUE", "01911223344");
  const nadia = await contact("Nadia (cousin)", "RELATIVE", "01611556677", dhaka(2026, 3, 10));
  const rahim = await contact("Rahim Store", "SHOP");
  // Sumon: ৳5,000 from bKash, due back tomorrow (10 Nov).
  await prisma.iouLoan.create({
    data: { userId, contactId: sumon.id, direction: "LENT", amount: tk(5000), startedOn: day(2026, 9, 20), dueOn: day(2026, 11, 10), note: "For his sister's admission fee", createdAt: dhaka(2026, 9, 20, 19), transactionId: await tx(userId, w["bKash"], "EXPENSE", 5000, dhaka(2026, 9, 20, 19), "Lent to Sumon", "Money lent", "BKASH") },
  });
  // Settled loans from before tracking began (cash, so no wallet rows). They build each person's trust score.
  async function settledLoan(contactId: string, taka: number, startedOn: Date, dueOn: Date, repaidOn: Date) {
    const loan = await prisma.iouLoan.create({ data: { userId, contactId, direction: "LENT", amount: tk(taka), startedOn, dueOn, settledOn: repaidOn, createdAt: startedOn } });
    await prisma.iouPayment.create({ data: { loanId: loan.id, amount: tk(taka), paidOn: repaidOn, createdAt: repaidOn } });
  }
  // Tanvir repaid once on time and once three weeks late (Fair). Rumana always repays early (Reliable).
  await settledLoan(tanvir.id, 1500, day(2026, 1, 15), day(2026, 2, 15), day(2026, 2, 10));
  await settledLoan(tanvir.id, 3000, day(2026, 6, 2), day(2026, 6, 30), day(2026, 7, 20));
  const rumanaContact = await contact("Rumana (sister)", "RELATIVE", "01722334455", dhaka(2026, 5, 5));
  await settledLoan(rumanaContact.id, 4000, day(2026, 5, 5), day(2026, 6, 5), day(2026, 6, 1));
  await settledLoan(rumanaContact.id, 2500, day(2026, 7, 1), day(2026, 7, 31), day(2026, 7, 28));
  // Arif: ৳2,000 in cash, overdue since 25 Oct.
  await prisma.iouLoan.create({
    data: { userId, contactId: arif.id, direction: "LENT", amount: tk(2000), startedOn: day(2026, 9, 25), dueOn: day(2026, 10, 25), createdAt: dhaka(2026, 9, 25, 14), transactionId: await tx(userId, w["Cash"], "EXPENSE", 2000, dhaka(2026, 9, 25, 14), "Lent to Arif", "Money lent", "CASH") },
  });
  // Nadia lent Rafi ৳10,000 in March for the laptop down payment; ৳4,000 paid back so far (in cash, before tracking).
  const nadiaLoan = await prisma.iouLoan.create({ data: { userId, contactId: nadia.id, direction: "BORROWED", amount: tk(10000), startedOn: day(2026, 3, 10), dueOn: day(2026, 12, 31), installments: 5, note: "Laptop down payment", createdAt: dhaka(2026, 3, 10) } });
  await prisma.iouPayment.createMany({
    data: [
      { loanId: nadiaLoan.id, amount: tk(2000), paidOn: day(2026, 5, 10), createdAt: dhaka(2026, 5, 10) },
      { loanId: nadiaLoan.id, amount: tk(2000), paidOn: day(2026, 7, 10), createdAt: dhaka(2026, 7, 10) },
    ],
  });
  // Baki at the corner shop (goods, so no wallet movement), settled at the end of the month.
  await prisma.iouLoan.create({ data: { userId, contactId: rahim.id, direction: "BORROWED", amount: tk(1850), startedOn: day(2026, 11, 1), dueOn: day(2026, 11, 30), note: "Groceries on baki", createdAt: dhaka(2026, 11, 1, 20) } });

  // ── Member 2 · Nafis — Savings goals (the emergency fund is shown first, read live from the emergency module) ──
  const laptopGoal = await prisma.goal.create({
    data: { userId, name: "Laptop upgrade", kind: "GADGET", icon: "laptop", target: tk(80000), targetDate: day(2027, 12, 31), priority: 1, openingSaved: tk(18000), createdAt: dhaka(2026, 9, 1) },
  });
  // The ৳2,000 "Laptop fund" transfer on 5 Nov (already in November's spending) is this goal's contribution.
  await prisma.goalContribution.create({ data: { goalId: laptopGoal.id, amount: tk(2000), madeOn: day(2026, 11, 5), transactionId: txIds["laptopFund"] } });
  await prisma.goal.create({
    data: { userId, name: "Hajj for parents", kind: "HAJJ", icon: "moon", target: tk(600000), targetDate: day(2030, 12, 31), priority: 2, openingSaved: tk(40000), createdAt: dhaka(2026, 10, 1) },
  });
  // AI Money Assistant: daily question limit per user (admin setting).
  await prisma.platformSetting.create({ data: { key: "assistantDailyLimit", value: "20" } });

  // ── Member 3 · Taufiqur — NBR rules for FY 2026-27 (admin reference data, amounts in taka) ──
  await prisma.taxYear.create({
    data: {
      label: "2026-27", startsOn: day(2026, 7, 1), endsOn: day(2027, 6, 30), active: true, inflationPct: 9,
      taxFree: { GENERAL: 350000, WOMAN_SENIOR: 400000, DISABLED: 475000, FREEDOM_FIGHTER: 500000 },
      slabs: [{ width: 100000, ratePct: 5 }, { width: 400000, ratePct: 10 }, { width: 500000, ratePct: 15 }, { width: 500000, ratePct: 20 }, { width: 2000000, ratePct: 25 }, { width: null, ratePct: 30 }],
      salaryExemptCap: tk(450000), rebateIncomePct: 3, rebateInvestPct: 15, rebateCap: tk(1000000),
      minimumTax: { DHAKA_CTG: 5000, OTHER_CITY: 4000, ELSEWHERE: 3000 },
      freelanceExempt: true, // Sixth Schedule: individual IT-enabled-services income through banks is tax-free until 30 June 2027
    },
  });
  const options = [
    { key: "DPS", name: "Deposit Pension Scheme (DPS)", rebateEligible: true, annualCap: tk(120000), returnMinBps: 750, returnMaxBps: 900, risk: "LOW", minYears: 1, maxYears: null, lockIn: "3–10 years, monthly deposits" },
    { key: "FDR", name: "Fixed Deposit (FDR)", rebateEligible: false, annualCap: null, returnMinBps: 800, returnMaxBps: 1000, risk: "LOW", minYears: 0, maxYears: 3, lockIn: "3 months – 3 years" },
    { key: "SANCHAYAPATRA", name: "Sanchayapatra (savings certificates)", rebateEligible: true, annualCap: tk(500000), returnMinBps: 1100, returnMaxBps: 1230, risk: "LOW", minYears: 3, maxYears: null, lockIn: "3–5 years" },
    { key: "TBOND", name: "Government treasury bond", rebateEligible: true, annualCap: null, returnMinBps: 1150, returnMaxBps: 1250, risk: "LOW", minYears: 2, maxYears: null, lockIn: "2–20 years (can be sold early)" },
    { key: "MUTUAL_FUND", name: "Listed mutual fund", rebateEligible: true, annualCap: null, returnMinBps: 600, returnMaxBps: 1400, risk: "MEDIUM", minYears: 3, maxYears: null, lockIn: "None (sold at market price)" },
    { key: "SHARES", name: "DSE-listed shares", rebateEligible: true, annualCap: null, returnMinBps: 0, returnMaxBps: 1800, risk: "HIGH", minYears: 5, maxYears: null, growthOnly: true, lockIn: "None (sold at market price)" },
    { key: "INSURANCE", name: "Life insurance premium", rebateEligible: true, annualCap: null, returnMinBps: 400, returnMaxBps: 600, risk: "LOW", minYears: 5, maxYears: null, lockIn: "Policy term (10–20 years)" },
  ];
  await prisma.investmentOption.createMany({ data: options.map((o, i) => ({ ...o, sortOrder: i })) });
  const providers = [
    { optionKey: "DPS", name: "Dutch-Bangla Bank", channel: "Any branch", rateText: "About 8.5% (5-year DPS)", minAmount: tk(500), lockIn: "3–10 years", documents: ["NID", "2 photos", "Nominee's NID and photo"] },
    { optionKey: "DPS", name: "BRAC Bank", channel: "Any branch or the Astha app", rateText: "About 8% (3-year DPS)", minAmount: tk(1000), lockIn: "3–10 years", documents: ["NID", "2 photos", "Nominee's NID and photo"] },
    { optionKey: "FDR", name: "Dutch-Bangla Bank", channel: "Any branch", rateText: "About 9% for 1 year", minAmount: tk(10000), lockIn: "3 months – 3 years", documents: ["NID", "2 photos", "TIN above ৳10 lakh"] },
    { optionKey: "SANCHAYAPATRA", name: "National Savings Directorate", channel: "Bank, post office or NSD office (online system)", rateText: "Paribar 11.9% · 5-year Bangladesh 11.8%", minAmount: tk(10000), lockIn: "3–5 years", documents: ["NID", "TIN (above ৳5 lakh)", "2 photos", "Bank account (MICR cheque)"], link: "https://nationalsavings.gov.bd" },
    { optionKey: "TBOND", name: "Bangladesh Bank (via your bank)", channel: "A primary-dealer bank, BO-linked account", rateText: "About 12% (5-year bond)", minAmount: tk(100000), lockIn: "2–20 years", documents: ["NID", "Bank account", "BO account for trading"], link: "https://www.bb.org.bd" },
    { optionKey: "MUTUAL_FUND", name: "Asset management company", channel: "AMC office or a stock broker", rateText: "Past 6–14% a year, not guaranteed", minAmount: tk(5000), lockIn: "None", documents: ["NID", "BO account", "Bank account"] },
    { optionKey: "SHARES", name: "Dhaka Stock Exchange (through a broker)", channel: "Broker house · BO account", rateText: "Market-linked", minAmount: tk(5000), lockIn: "None", documents: ["NID", "BO account", "Bank account", "Photo"], link: "https://www.dsebd.org" },
    { optionKey: "INSURANCE", name: "Any licensed life insurer", channel: "Insurer's agent or app", rateText: "Bonus-linked, about 4–6%", minAmount: tk(10000), lockIn: "Policy term", documents: ["NID", "Photo", "Nominee details"] },
  ];
  await prisma.investmentProvider.createMany({ data: providers.map((p, i) => ({ ...p, sortOrder: i })) });
  // Rafi's tax profile (freelance income projected for the year) and his DPS so far this fiscal year.
  await prisma.taxProfile.create({ data: { userId, fiscalYear: "2026-27", grossSalary: 0n, festivalBonus: 0n, businessIncome: 0n, freelanceIncome: tk(649200), otherIncome: 0n, category: "GENERAL", location: "DHAKA_CTG" } });
  await prisma.investment.createMany({
    data: [7, 8, 9, 10].map((m) => ({ userId, fiscalYear: "2026-27", optionKey: "DPS", amount: tk(5000), madeOn: day(2026, m, 28), note: "Monthly DPS", createdAt: dhaka(2026, m, 28) })),
  });

  // ── Member 4 · Shifat — Household "Ahmed family": Rafi (owner) and his sister Rumana share their parents' costs ──
  const rumana = await prisma.user.create({ data: { name: "Rumana Ahmed", email: "rumana@lifeledger.test", passwordHash, role: "USER", lifeStage: "Salaried · Married" } });
  const rw = {
    bKash: (await prisma.wallet.create({ data: { userId: rumana.id, name: "bKash", type: "MOBILE", label: "Mobile wallet", mask: "771", balance: tk(6200), sortOrder: 0 } })).id,
    bank: (await prisma.wallet.create({ data: { userId: rumana.id, name: "Prime Bank", type: "BANK", label: "Salary account", mask: "3310", balance: tk(21500), sortOrder: 1 } })).id,
  };
  for (const m of [10, 11]) await tx(rumana.id, rw.bank, "INCOME", 38000, dhaka(2026, m, 1, 10), "Salary", "Salary", "BANK");
  // Household tabs: a tab's balance is what the others owe that member (Rafi −৳500, Rumana +৳500 → Rafi settles ৳500).
  const tabOf = (who: string, taka: number) => prisma.wallet.create({ data: { userId: who, name: "Household tab", type: "HOUSEHOLD", label: "Shared with your household", balance: tk(taka), sortOrder: 99 } });
  const rafiTab = await tabOf(userId, -500);
  const rumanaTab = await tabOf(rumana.id, 500);

  const household = await prisma.household.create({ data: { name: "Ahmed family", createdAt: dhaka(2026, 10, 1, 9) } });
  const rafiMember = await prisma.householdMember.create({
    data: { householdId: household.id, userId, email: "rafi@lifeledger.test", name: "Rafi Ahmed", role: "OWNER", status: "ACTIVE", tabWalletId: rafiTab.id, visible: ["income", "emergencyFund"], invitedAt: dhaka(2026, 10, 1, 9), joinedAt: dhaka(2026, 10, 1, 9) },
  });
  const rumanaMember = await prisma.householdMember.create({
    data: { householdId: household.id, userId: rumana.id, email: "rumana@lifeledger.test", name: "Rumana Ahmed", role: "CONTRIBUTOR", status: "ACTIVE", tabWalletId: rumanaTab.id, visible: ["goals"], invitedAt: dhaka(2026, 10, 1, 9, 5), joinedAt: dhaka(2026, 10, 2, 21) },
  });
  // A pending invite (no account yet).
  await prisma.householdMember.create({ data: { householdId: household.id, email: "tania@lifeledger.test", name: "Tania Ahmed", role: "VIEWER", status: "INVITED", invitedAt: dhaka(2026, 11, 6, 20) } });

  // Shared expenses (before the 30-day window). The payer moves the bill into their tab; each half is an expense from each tab.
  async function shared(payer: { member: string; user: string; wallet: string; tab: string; method: PayMethod }, title: string, catName: string, taka: number, at: Date) {
    const moved = await prisma.walletTransfer.create({ data: { userId: payer.user, fromWalletId: payer.wallet, toWalletId: payer.tab, amount: tk(taka), note: `Paid "${title}" for the household`, occurredAt: at } });
    const expense = await prisma.sharedExpense.create({
      data: { householdId: household.id, paidById: payer.member, title, categoryName: catName, amount: tk(taka), spentOn: day(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()), splitRule: "EQUAL", transferId: moved.id, createdAt: at },
    });
    const payerName = payer.user === userId ? "Rafi Ahmed" : "Rumana Ahmed";
    for (const m of [{ id: rafiMember.id, user: userId, tab: rafiTab.id }, { id: rumanaMember.id, user: rumana.id, tab: rumanaTab.id }]) {
      const share = await tx(m.user, m.tab, "EXPENSE", taka / 2, at, `${title} (household share)`, catName, payer.method, `Paid by ${payerName}`);
      await prisma.expenseShare.create({ data: { expenseId: expense.id, memberId: m.id, percentX100: 5000, amount: tk(taka / 2), transactionId: share } });
    }
  }
  await shared({ member: rafiMember.id, user: userId, wallet: w["DBBL Bank"], tab: rafiTab.id, method: "BANK" }, "Parents' medicine & check-up", "Health", 4000, dhaka(2026, 10, 3, 18));
  await shared({ member: rumanaMember.id, user: rumana.id, wallet: rw.bKash, tab: rumanaTab.id, method: "BKASH" }, "Parents' groceries", "Groceries", 5000, dhaka(2026, 10, 8, 17));
  await prisma.householdBudgetLine.createMany({ data: [{ householdId: household.id, categoryName: "Groceries", monthlyLimit: tk(6000) }, { householdId: household.id, categoryName: "Health", monthlyLimit: tk(5000) }] });
  const reserve = await prisma.sharedGoal.create({ data: { householdId: household.id, name: "Parents' medical reserve", target: tk(60000), targetDate: day(2027, 6, 30), createdAt: dhaka(2026, 10, 1, 9, 10) } });
  await prisma.sharedGoalContribution.createMany({
    data: [
      { goalId: reserve.id, memberId: rafiMember.id, amount: tk(3000), madeOn: day(2026, 10, 9), transactionId: await tx(userId, w["bKash"], "EXPENSE", 3000, dhaka(2026, 10, 9, 20), "Parents' medical reserve (shared goal)", "Goal contribution", "BKASH") },
      { goalId: reserve.id, memberId: rumanaMember.id, amount: tk(5000), madeOn: day(2026, 10, 25), transactionId: await tx(rumana.id, rw.bank, "EXPENSE", 5000, dhaka(2026, 10, 25, 11), "Parents' medical reserve (shared goal)", "Goal contribution", "BANK") },
    ],
  });
  await prisma.householdActivity.createMany({
    data: [
      { actor: "Rafi Ahmed", text: "created Ahmed family", createdAt: dhaka(2026, 10, 1, 9) },
      { actor: "Rafi Ahmed", text: "invited Rumana Ahmed as a contributor", createdAt: dhaka(2026, 10, 1, 9, 5) },
      { actor: "Rafi Ahmed", text: "created the shared goal Parents' medical reserve (৳60,000)", createdAt: dhaka(2026, 10, 1, 9, 10) },
      { actor: "Rumana Ahmed", text: "joined the household", createdAt: dhaka(2026, 10, 2, 21) },
      { actor: "Rafi Ahmed", text: "added Parents' medicine & check-up (৳4,000, split equally)", createdAt: dhaka(2026, 10, 3, 18) },
      { actor: "Rumana Ahmed", text: "added Parents' groceries (৳5,000, split equally)", createdAt: dhaka(2026, 10, 8, 17) },
      { actor: "Rafi Ahmed", text: "added ৳3,000 to Parents' medical reserve", createdAt: dhaka(2026, 10, 9, 20) },
      { actor: "Rumana Ahmed", text: "added ৳5,000 to Parents' medical reserve", createdAt: dhaka(2026, 10, 25, 11) },
      { actor: "Rafi Ahmed", text: "invited Tania Ahmed as a viewer", createdAt: dhaka(2026, 11, 6, 20) },
    ].map((a) => ({ ...a, householdId: household.id })),
  });

  // Remittance Yield Tracker: Rafi's freelance payouts, linked to the incomes already in the tracker (not counted twice).
  const usd = 1225000; // ৳122.50 per USD × 10,000 (the fixture rate)
  const payouts: [string, Date, number, string, string, number, number, boolean][] = [
    ["Fiverr payout", dhaka(2026, 10, 10, 12), 155, "APP", "Payoneer", 18600, 0, false],
    ["Upwork payout", dhaka(2026, 10, 22, 12), 118, "BANK", "DBBL (SWIFT)", 14200, 300, true],
    ["Fiverr payout", dhaka(2026, 11, 3, 9), 106, "APP", "Payoneer", 12800, 0, false],
    ["Upwork payout", dhaka(2026, 11, 8, 16), 202, "APP", "Wise", 24600, 0, false],
  ];
  for (const [desc, at, dollars, channel, channelName, credited, fees, incentive] of payouts) {
    await prisma.remittance.create({
      data: {
        userId, receivedById: userId, currency: "USD", foreignCents: BigInt(dollars * 100), channel, channelName, creditedBdt: tk(credited), fees: tk(fees),
        marketRateX10000: usd, incentiveCredited: incentive, receivedOn: day(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()), walletId: w["DBBL Bank"],
        transactionId: await historyTx(desc, at), linked: true, createdAt: at,
      },
    });
  }
  // Today's market rates (the FX cache; FX_MODE=fixture). The live mode fills this from the ExchangeRate API.
  const fixture: Record<string, number> = { USD: 122.5, EUR: 133.2, GBP: 155.8, SAR: 32.65, AED: 33.35, MYR: 27.9 };
  // With FX_MODE=live the cache is left empty, so the first visit fetches real rates from the API.
  if (process.env.FX_MODE !== "live") {
    await prisma.fxRate.createMany({ data: Object.entries(fixture).map(([currency, rate]) => ({ day: day(2026, 11, 9), currency, bdtX10000: Math.round(rate * 10000), source: "fixture" })) });
  }
  // Sample news for "Things to Know" (NEWS_MODE=live replaces them with NewsData.io articles on the first visit / 05:00 cron).
  if (process.env.NEWS_MODE !== "live") {
    await prisma.newsArticle.createMany({ data: MOCK_NEWS.map((a) => ({ ...a, topic: newsTopic(a.title, a.description) })) });
  }
  // MFS cash-out fees (admin reference data; per-withdrawal limits make larger amounts split into pieces).
  const fees = [
    { provider: "bKash", method: "AGENT", upTo: tk(25000), rateBps: 185, note: "App cash-out at an agent" },
    { provider: "bKash", method: "ATM", upTo: tk(20000), rateBps: 150, note: "Partner bank ATM" },
    { provider: "Nagad", method: "AGENT", upTo: tk(25000), rateBps: 129, note: "App cash-out at an agent" },
    { provider: "Rocket", method: "AGENT", upTo: tk(25000), rateBps: 167, note: "Cash-out at an agent" },
    { provider: "Rocket", method: "ATM", upTo: tk(20000), rateBps: 90, note: "DBBL ATM" },
  ];
  await prisma.mfsFee.createMany({ data: fees.map((f, i) => ({ ...f, sortOrder: i })) });

  // ── Member 4 · Shifat — Life-event templates (admin reference data, taka at today's prices) and one plan ──
  const templates = [
    { type: "MARRIAGE", name: "Marriage", icon: "heart", monthlyCost: 8000, components: [["Venue & catering", 350000], ["Clothes & jewellery", 200000], ["Holud & gifts", 60000], ["Photography", 40000], ["Honeymoon", 50000]] },
    { type: "MOVING_OUT", name: "Moving out", icon: "house", monthlyCost: 15000, components: [["Advance rent (2 months)", 36000], ["Furniture", 60000], ["Kitchen set-up", 25000], ["Moving van", 5000]] },
    { type: "CHILD", name: "A child", icon: "baby", monthlyCost: 12000, components: [["Hospital & delivery", 80000], ["Baby items", 30000], ["First-year check-ups", 20000]] },
    { type: "EDUCATION_LOCAL", name: "Higher study (Bangladesh)", icon: "graduation-cap", monthlyCost: 0, components: [["Admission", 50000], ["Tuition (2 years)", 300000], ["Books & laptop", 60000]] },
    { type: "EDUCATION_ABROAD", name: "Study abroad", icon: "plane", monthlyCost: 0, components: [["Applications & IELTS", 60000], ["Visa & air ticket", 150000], ["First-year tuition", 1500000], ["Settling-in money", 300000]] },
    { type: "HOME", name: "Buy a home", icon: "building", monthlyCost: 25000, components: [["Down payment (20%)", 1200000], ["Registration & fees", 400000], ["Interior", 300000]] },
    { type: "JOB_CHANGE", name: "Job change", icon: "briefcase", monthlyCost: 0, components: [["A gap month's costs", 45000], ["Courses & certification", 20000], ["Relocation", 15000]] },
    { type: "BUSINESS", name: "Start a business", icon: "store", monthlyCost: 0, components: [["Trade licence & registration", 15000], ["Equipment", 150000], ["First stock", 200000], ["Three months' running costs", 120000]] },
  ] as const;
  await prisma.lifeEventTemplate.createMany({
    data: templates.map((t, i) => ({ type: t.type, name: t.name, icon: t.icon, monthlyCost: tk(t.monthlyCost), components: t.components.map(([label, amount]) => ({ label, amount })), sortOrder: i })),
  });
  // Rafi is planning to marry in December 2028 (no honeymoon for now).
  await prisma.lifeEventPlan.create({
    data: {
      userId, type: "MARRIAGE", name: "My wedding", eventDate: day(2028, 12, 15), monthlyCost: tk(8000), inflationBps: 900, savedSoFar: 0n, createdAt: dhaka(2026, 11, 2, 21),
      components: templates[0].components.map(([label, amount]) => ({ label, amount, included: label !== "Honeymoon" })),
    },
  });

  // ── Member 3 · Taufiqur — Alerts: Rafi's thresholds, then the real detectors run once (as the 7 AM cron would) ──
  await prisma.alertPreference.create({ data: { userId, quietStart: "22:00", quietEnd: "07:00", weeklyDigest: true } });
  try {
    const alerts = await import("../src/server/modules/alerts/service");
    const result = await alerts.scan(userId);
    console.log(`Risk alerts raised for Rafi: ${result.titles.join(" · ") || "none"}`);
    await alerts.digest(userId); // his weekly email digest (mock Resend), so the delivery log has an entry
  } catch (err) {
    console.warn("Skipped the alert scan:", (err as Error).message);
  } finally {
    await (await import("../src/server/infra/db")).prisma.$disconnect(); // the app's own client, opened by the scan
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
