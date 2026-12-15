// Tracker service: the only public door into the tracker module. Route handlers, pages and
// other modules (bills, debt, goals, household) record money through recordTransaction().
import type { Bucket, Category, TxSource, TxType, Wallet } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, sumPaisa, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { addDays, addMonths, dhakaDay, dhakaNoon, dhakaStart, fmtDay, fmtMonth, monthKey, monthRange, parseYmd, today, ymd } from "@/server/core/time";
import { prisma, type Db } from "@/server/infra/db";
import { emit } from "@/server/infra/events";
import * as repo from "./repo";
import type { TxWithRelations } from "./repo";
import {
  balanceEffect, defaultMethod, findDuplicatePairs, firstRunOn, mapCsv, MATCH_DAYS, merchantKey, mergeOrder, monthSplit, nextRuleStatus, pairKey,
  planStatement, statementKeys, suggestCategory,
} from "./rules";
import type { LedgerEntry, LinePlan } from "./rules";
import type { CreateTransactionInput, ImportCsvInput, ListTransactionsQuery, ResolveDuplicateInput, UpdateTransactionInput } from "./schemas";

export const BUCKET_LABEL: Record<Bucket, string> = {
  ESSENTIALS: "Essentials",
  DISCRETIONARY: "Discretionary",
  DEBT: "Debt",
  SAVINGS: "Savings",
  GOALS: "Goals",
};

// ── Shapes sent to the client (amounts in taka + ready-made ৳ text) ──

export function toWalletDto(w: Wallet) {
  const subtitle =
    w.type === "MOBILE" ? `••• ${w.mask ?? ""} · ${w.label ?? "Mobile wallet"}`
    : w.type === "BANK" ? `${w.label ?? "Account"} ••• ${w.mask ?? ""}`
    : (w.label ?? "In hand");
  // One short line for the account list: "Current ••4021", "Personal ••458", or the type when nothing is set.
  const account = [w.label, w.mask && `••${w.mask}`].filter(Boolean).join(" ") || (w.type === "CASH" ? "In hand" : w.type === "MOBILE" ? "Mobile wallet" : "Account");
  return { id: w.id, name: w.name, type: w.type, subtitle, account, label: w.label, mask: w.mask, displayName: w.name, balance: toTaka(w.balance), balanceText: formatBDT(w.balance) };
}

/** Which card a wallet is shown on: every bank account on one "Bank" card; cash and mobile wallets by name. */
const groupKey = (w: { type: string; name: string }) => (w.type === "BANK" ? "bank" : w.name.trim().toLowerCase());

export function toTransactionDto(tx: TxWithRelations) {
  const day = dhakaDay(tx.occurredAt);
  const signed = tx.type === "INCOME" ? tx.amount : -tx.amount;
  return {
    id: tx.id,
    type: tx.type,
    date: ymd(day),
    dateLabel: fmtDay(day),
    description: tx.description,
    note: tx.note,
    amount: toTaka(tx.amount),
    amountText: formatBDT(signed, { sign: true }),
    category: tx.category,
    bucket: tx.bucket,
    wallet: tx.wallet,
    walletLabel: tx.method === "CARD" ? "Card" : tx.wallet.name,
    method: tx.method,
    source: tx.source,
    autoCategorized: tx.autoCategorized,
    recurring: tx.recurring,
    onStatement: tx.statementRef !== null, // confirmed by an imported bank/bKash statement
    billId: tx.billPayment?.billId ?? null,
  };
}

// ── Wallets & categories ──

export async function listWallets(userId: string) {
  const wallets = await repo.findWallets(userId);
  const total = sumPaisa(wallets.map((w) => w.balance));
  const dtos = wallets.map(toWalletDto);
  // One card per group, in the wallets' own order: Cash, bKash, Nagad, and one "Bank" card for every bank account.
  // The Bank card is always there, so a first bank account can be added from it.
  const groups = new Map<string, typeof dtos>([["bank", []]]);
  for (const w of dtos) groups.set(groupKey(w), [...(groups.get(groupKey(w)) ?? []), w]);
  // Two accounts with the same name need telling apart in drop-downs: "DBBL Bank Current ••4021".
  const sameName = (w: (typeof dtos)[number]) => dtos.filter((o) => o.name.toLowerCase() === w.name.toLowerCase()).length > 1;
  for (const w of dtos) if (sameName(w)) w.displayName = `${w.name} ${w.account}`;
  const bank = groups.get("bank")!;
  groups.delete("bank");
  groups.set("bank", bank); // the Bank card goes last
  return {
    count: wallets.length, total: toTaka(total), totalText: formatBDT(total), wallets: dtos,
    groups: [...groups.entries()].map(([key, accounts]) => {
      const sum = sumPaisa(wallets.filter((w) => groupKey(w) === key).map((w) => w.balance));
      return { key, name: key === "bank" ? "Bank" : accounts[0].name, type: key === "bank" ? ("BANK" as const) : accounts[0].type, totalText: formatBDT(sum), accounts };
    }),
  };
}

export async function createWallet(userId: string, input: { name: string; type: Wallet["type"]; label?: string; mask?: string; openingBalance: Paisa }) {
  // The same name is fine for a second account, as long as the last digits tell them apart.
  if (await repo.findWalletByAccount(userId, input.name, input.mask ?? null)) {
    throw new ApiError(409, input.mask ? `You already have a ${input.name} account ending ${input.mask}` : `You already have ${input.name} — add the last digits to tell the two accounts apart`);
  }
  const count = (await repo.findWallets(userId)).length;
  const wallet = await prisma.wallet.create({
    data: { userId, name: input.name, type: input.type, label: input.label, mask: input.mask, balance: input.openingBalance, sortOrder: count },
  });
  return toWalletDto(wallet);
}

export async function updateWallet(userId: string, id: string, patch: { name?: string; label?: string; mask?: string }) {
  const wallet = await repo.findWallet(userId, id);
  if (!wallet) throw notFound("Wallet");
  if (patch.name || patch.mask) {
    const clash = await repo.findWalletByAccount(userId, patch.name ?? wallet.name, patch.mask ?? wallet.mask);
    if (clash && clash.id !== id) throw new ApiError(409, `You already have that ${patch.name ?? wallet.name} account`);
  }
  return toWalletDto(await prisma.wallet.update({ where: { id }, data: patch }));
}

/**
 * Close an account. With no history it is simply deleted. With history it is kept but hidden (closedAt), so past
 * entries still show where the money went. It must be empty first, or the money would vanish from your total,
 * and no active bill may still be paid from it.
 */
export async function deleteWallet(userId: string, id: string) {
  const wallet = await repo.findWallet(userId, id);
  if (!wallet || wallet.closedAt) throw notFound("Wallet");
  const [transactions, transfers, bills] = await Promise.all([
    prisma.transaction.count({ where: { walletId: id } }),
    prisma.walletTransfer.count({ where: { OR: [{ fromWalletId: id }, { toWalletId: id }] } }),
    prisma.bill.count({ where: { walletId: id, active: true } }),
  ]);
  if (transactions === 0 && transfers === 0 && bills === 0) {
    await prisma.wallet.delete({ where: { id } }); // nothing points at it: delete (its recurring rules go too)
    return { deleted: id, closed: false, name: wallet.name };
  }
  if (wallet.balance !== 0n) throw new ApiError(409, `${wallet.name} still holds ${formatBDT(wallet.balance)} — move it to another wallet first`);
  if (bills > 0) throw new ApiError(409, `${bills} bill${bills === 1 ? " is" : "s are"} paid from ${wallet.name} — change ${bills === 1 ? "its" : "their"} wallet first`);
  await prisma.$transaction([
    prisma.wallet.update({ where: { id }, data: { closedAt: new Date() } }),
    prisma.recurringRule.updateMany({ where: { walletId: id }, data: { active: false } }), // nothing new lands in it
  ]);
  return { deleted: id, closed: true, name: wallet.name };
}

export async function listCategories() {
  const categories = await repo.findCategories();
  return categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind, icon: c.icon, bucket: c.bucket }));
}

// ── Smart categorisation ──

/** Category for a new entry: the user's choice → a learned rule → a built-in keyword → "Other". */
async function resolveCategory(userId: string, type: TxType, description: string, categoryId?: string) {
  if (categoryId) {
    const chosen = await repo.findCategory(categoryId);
    if (!chosen) throw notFound("Category");
    if (chosen.kind !== type) throw new ApiError(400, `${chosen.name} is an ${chosen.kind.toLowerCase()} category`);
    return { category: chosen, auto: false };
  }
  const rules = await repo.findRules(userId);
  const hit = suggestCategory(description, rules.map((r) => ({ keyword: r.keyword, categoryName: r.category.name, status: r.status })));
  const suggested = hit ? await repo.findCategoryByName(hit.categoryName) : null;
  if (suggested && suggested.kind === type) return { category: suggested, auto: true };
  const fallback = await repo.findCategoryByName(type === "INCOME" ? "Other income" : "Other");
  if (!fallback) throw new ApiError(500, "Reference categories are missing — run the seed");
  return { category: fallback, auto: false };
}

/** The user tagged this merchant by hand: count it, and after LEARN_AFTER tags the rule auto-applies. */
async function learnFromTag(db: Db, userId: string, description: string, categoryId: string) {
  const keyword = merchantKey(description);
  if (!keyword) return;
  const rule = await db.categoryRule.findUnique({ where: { userId_keyword: { userId, keyword } } });
  if (rule && rule.categoryId === categoryId) {
    const hits = rule.hits + 1;
    await db.categoryRule.update({ where: { id: rule.id }, data: { hits, status: nextRuleStatus(hits, rule.status) } });
  } else {
    // New merchant, or the user moved it to another category: start counting again.
    await db.categoryRule.upsert({
      where: { userId_keyword: { userId, keyword } },
      create: { userId, keyword, categoryId, hits: 1, status: "PENDING" },
      update: { categoryId, hits: 1, status: "PENDING" },
    });
  }
}

export async function suggest(userId: string, description: string) {
  const { category, auto } = await resolveCategory(userId, "EXPENSE", description);
  return {
    description,
    keyword: merchantKey(description),
    matched: auto,
    category: { id: category.id, name: category.name, icon: category.icon },
    bucket: category.bucket,
    bucketLabel: category.bucket ? BUCKET_LABEL[category.bucket] : null,
  };
}

export async function listRules(userId: string) {
  const rules = await repo.findRules(userId);
  return rules.map((r) => ({
    id: r.id,
    keyword: r.keyword,
    category: { id: r.category.id, name: r.category.name, icon: r.category.icon },
    bucket: r.category.bucket,
    hits: r.hits,
    status: r.status,
    message:
      r.status === "PENDING"
        ? `Tagged "${r.keyword}" as ${r.category.name} once — one more time and it becomes automatic.`
        : `Future "${r.keyword}" entries go to ${r.category.name}${r.category.bucket ? ` · ${BUCKET_LABEL[r.category.bucket]}` : ""} automatically.`,
  }));
}

export async function keepRule(userId: string, id: string) {
  if (!(await repo.findRule(userId, id))) throw notFound("Rule");
  await prisma.categoryRule.update({ where: { id }, data: { status: "KEPT" } });
  return (await listRules(userId)).find((r) => r.id === id);
}

export async function undoRule(userId: string, id: string) {
  const rule = await repo.findRule(userId, id);
  if (!rule) throw notFound("Rule");
  await prisma.categoryRule.delete({ where: { id } });
  return { deleted: id, keyword: rule.keyword };
}

// ── Transactions ──

type RecordOptions = {
  source?: "MANUAL" | "IMPORT" | "BILL" | "RECURRING";
  recurring?: boolean;
  learn?: boolean; // false for system entries (bills, recurring) so they don't train the categoriser
  /** Runs inside the same DB transaction, e.g. bills store their BillPayment row here. */
  afterCreate?: (db: Db, tx: TxWithRelations) => Promise<void>;
};

export async function recordTransaction(userId: string, input: CreateTransactionInput, opts: RecordOptions = {}) {
  const wallet = await repo.findWallet(userId, input.walletId);
  if (!wallet) throw notFound("Wallet");
  const { category, auto } = await resolveCategory(userId, input.type, input.description, input.categoryId);
  const day = input.date ? parseYmd(input.date) : today();
  const bucket = input.type === "INCOME" ? null : (input.bucket ?? category.bucket ?? "DISCRETIONARY");

  const result = await prisma.$transaction(async (db) => {
    const tx = await db.transaction.create({
      data: {
        userId,
        walletId: wallet.id,
        type: input.type,
        amount: input.amount,
        occurredAt: dhakaNoon(day),
        description: input.description,
        note: input.note,
        categoryId: category.id,
        bucket,
        method: input.method ?? defaultMethod(wallet),
        source: opts.source ?? "MANUAL",
        autoCategorized: auto,
        recurring: opts.recurring ?? Boolean(input.repeatMonthly),
      },
      include: repo.txInclude,
    });
    // The wallet balance changes in the same DB transaction, so the two can never disagree.
    const updatedWallet = await db.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: balanceEffect(input.type, input.amount) } },
    });
    if (input.categoryId && opts.learn !== false) await learnFromTag(db, userId, input.description, input.categoryId);
    if (input.repeatMonthly) {
      await db.recurringRule.create({
        data: {
          userId, walletId: wallet.id, categoryId: category.id, type: input.type, amount: input.amount,
          description: input.description, method: tx.method, dayOfMonth: day.getUTCDate(), nextRunOn: addMonths(day, 1),
        },
      });
    }
    if (opts.afterCreate) await opts.afterCreate(db, tx);
    return { tx, updatedWallet };
  });

  await emit({ name: "transaction.recorded", userId, transactionId: result.tx.id });
  return { transaction: toTransactionDto(result.tx), wallet: toWalletDto(result.updatedWallet) };
}

/** Newest first; `offset` skips that many (0 when left out), so "Load more" can ask for the next page. */
export async function listTransactions(userId: string, q: Omit<ListTransactionsQuery, "offset"> & { offset?: number }) {
  const where = {
    userId,
    type: q.type,
    categoryId: q.categoryId,
    bucket: q.bucket,
    walletId: q.walletId,
    occurredAt: {
      gte: q.from ? dhakaStart(parseYmd(q.from)) : undefined,
      lt: q.to ? dhakaStart(addDays(parseYmd(q.to), 1)) : undefined,
    },
    OR: q.q
      ? [
          { description: { contains: q.q, mode: "insensitive" as const } },
          { note: { contains: q.q, mode: "insensitive" as const } },
          { category: { name: { contains: q.q, mode: "insensitive" as const } } },
        ]
      : undefined,
  };
  const [total, rows] = await Promise.all([repo.countTransactions(where), repo.findTransactions(where, q.limit, q.offset ?? 0)]);
  return { total, count: rows.length, offset: q.offset ?? 0, transactions: rows.map(toTransactionDto) };
}

export async function getTransaction(userId: string, id: string) {
  const tx = await repo.findTransaction(userId, id);
  if (!tx) throw notFound("Transaction");
  return toTransactionDto(tx);
}

export async function updateTransaction(userId: string, id: string, patch: UpdateTransactionInput) {
  const old = await repo.findTransaction(userId, id);
  if (!old) throw notFound("Transaction");
  const type = patch.type ?? old.type;
  const amount = patch.amount ?? old.amount;
  const walletId = patch.walletId ?? old.walletId;
  const wallet = await repo.findWallet(userId, walletId);
  if (!wallet) throw notFound("Wallet");

  let category: Category | null = null;
  if (patch.categoryId) {
    category = await repo.findCategory(patch.categoryId);
    if (!category) throw notFound("Category");
    if (category.kind !== type) throw new ApiError(400, `${category.name} is an ${category.kind.toLowerCase()} category`);
  }
  const categoryChanged = category !== null && category.id !== old.categoryId;
  const bucket = type === "INCOME" ? null : (patch.bucket ?? (categoryChanged ? category!.bucket : old.bucket) ?? "DISCRETIONARY");
  const day = patch.date ? parseYmd(patch.date) : dhakaDay(old.occurredAt);
  const description = patch.description ?? old.description;

  const updated = await prisma.$transaction(async (db) => {
    // Undo the old effect on the old wallet, then apply the new effect on the (maybe new) wallet.
    await db.wallet.update({ where: { id: old.walletId }, data: { balance: { increment: -balanceEffect(old.type, old.amount) } } });
    await db.wallet.update({ where: { id: walletId }, data: { balance: { increment: balanceEffect(type, amount) } } });
    const tx = await db.transaction.update({
      where: { id },
      data: {
        type, amount, walletId, bucket, description,
        note: patch.note ?? old.note,
        method: patch.method ?? (patch.walletId ? defaultMethod(wallet) : old.method),
        occurredAt: patch.date ? dhakaNoon(day) : old.occurredAt,
        categoryId: category?.id ?? old.categoryId,
        autoCategorized: categoryChanged ? false : old.autoCategorized,
        statementRef: walletId !== old.walletId ? null : undefined, // a statement line belongs to one wallet
      },
      include: repo.txInclude,
    });
    // Correcting a category is exactly how the categoriser learns ("Pathao" → Transport).
    if (categoryChanged) await learnFromTag(db, userId, description, category!.id);
    return tx;
  });
  return toTransactionDto(updated);
}

export async function deleteTransaction(userId: string, id: string) {
  const tx = await repo.findTransaction(userId, id);
  if (!tx) throw notFound("Transaction");
  const wallet = await prisma.$transaction(async (db) => {
    const w = await db.wallet.update({ where: { id: tx.walletId }, data: { balance: { increment: -balanceEffect(tx.type, tx.amount) } } });
    await db.transaction.delete({ where: { id } }); // a linked BillPayment is removed too (cascade)
    return w;
  });
  await emit({ name: "transaction.deleted", userId, transactionId: id });
  return { deleted: id, billUnpaid: tx.billPayment?.billId ?? null, wallet: toWalletDto(wallet) };
}

// ── CSV import ──

/** An entry as the duplicate rules see it. */
function toLedgerEntry(tx: repo.EntryWithLinks): LedgerEntry {
  return {
    id: tx.id, kind: "entry", walletId: tx.walletId, day: ymd(dhakaDay(tx.occurredAt)), type: tx.type, amount: tx.amount,
    description: tx.description, categoryName: tx.category.name, tied: tx.statementRef !== null,
    locked: Boolean(tx.billPayment || tx.debtPayment || tx.iouPayment || tx.goalContrib),
  };
}

/** Where an entry the statement matched came from, in words for the preview. */
const ORIGIN: Record<TxSource, string> = { MANUAL: "added by you", BILL: "bill payment", RECURRING: "recurring entry", IMPORT: "imported earlier" };

/**
 * Imports a bank or bKash/Nagad statement. Every line is checked against the ledger first (rules.planStatement):
 * lines imported before are skipped, lines the user already recorded are tied to that entry instead of being
 * added again, and money moved between the user's own wallets becomes a transfer instead of spending + income.
 * Send dryRun: true first to preview; lines listed in importAnyway are imported as new entries regardless.
 */
export async function importCsv(userId: string, input: ImportCsvInput) {
  const wallet = await repo.findWallet(userId, input.walletId);
  if (!wallet) throw notFound("Wallet");
  const { header, rows, errors } = mapCsv(input.csv, input.mapping, (v) => toPaisa(v));
  if (rows.length === 0) throw new ApiError(400, "No rows could be read from the CSV", { header, errors });

  // Categorise every line with the same learned rules as manual entries.
  const rules = (await repo.findRules(userId)).map((r) => ({ keyword: r.keyword, categoryName: r.category.name, status: r.status }));
  const categories = new Map((await repo.findCategories()).map((c) => [c.name, c]));
  const keys = statementKeys(rows);
  const lines = rows.map((row, i) => {
    const hit = suggestCategory(row.description, rules);
    const suggested = hit ? categories.get(hit.categoryName) : undefined;
    const category = suggested?.kind === row.type ? suggested : categories.get(row.type === "INCOME" ? "Other income" : "Other")!;
    return { ...row, key: keys[i], category, categoryName: category.name, auto: category === suggested };
  });

  // Everything already in the ledger around the statement's dates that a line could repeat.
  const days = rows.map((r) => r.day).sort();
  const from = dhakaStart(addDays(parseYmd(days[0]), -MATCH_DAYS));
  const to = dhakaStart(addDays(parseYmd(days[days.length - 1]), MATCH_DAYS + 1));
  const [savedKeys, txs, transfers, wallets] = await Promise.all([
    repo.findStatementRefs(wallet.id, keys),
    repo.findEntriesBetween(userId, from, to, [...new Set(rows.map((r) => r.amount))]),
    repo.findTransfersBetween(userId, wallet.id, from, to),
    repo.findWallets(userId),
  ]);
  const entries: LedgerEntry[] = [
    ...txs.map(toLedgerEntry),
    // A transfer seen from this wallet: money in if it arrived here, money out if it left.
    ...transfers.map((t) => ({
      id: t.id, kind: "transfer" as const, walletId: wallet.id, day: ymd(dhakaDay(t.occurredAt)),
      type: (t.toWalletId === wallet.id ? "INCOME" : "EXPENSE") as TxType, amount: t.amount,
      description: `Transfer ${t.fromWallet.name} → ${t.toWallet.name}`, categoryName: "Transfer", tied: false, locked: true,
    })),
  ];
  const otherWallets = wallets.filter((w) => w.id !== wallet.id);
  const plans = planStatement(wallet.id, lines, { savedKeys, entries, otherWallets });

  // What happens to each line. Flagged lines are not added as new entries unless the user ticked "import anyway".
  const anyway = new Set(input.importAnyway);
  const planned = lines.map((l) => {
    const plan = plans.get(l.line)!;
    const action =
      plan.status === "DUPLICATE" ? "skip"
      : plan.status === "NEW" || anyway.has(l.line) ? "import"
      : plan.status === "MATCH" ? "link"
      : "transfer";
    return { ...l, plan, action };
  });

  const walletName = (id: string) => wallets.find((w) => w.id === id)?.name ?? "";
  const txById = new Map(txs.map((t) => [t.id, t]));
  const signed = (type: TxType, amount: Paisa) => formatBDT(type === "INCOME" ? amount : -amount, { sign: true });
  const count = (status: LinePlan["status"]) => planned.filter((p) => p.plan.status === status).length;
  const summary = {
    header,
    errors,
    totalRows: rows.length + errors.length,
    counts: { new: count("NEW"), match: count("MATCH"), transfer: count("TRANSFER"), duplicate: count("DUPLICATE") },
    toImport: planned.filter((p) => p.action === "import").length,
    lines: planned.slice(0, 300).map(({ plan, ...p }) => ({
      line: p.line, date: p.day, dateLabel: fmtDay(parseYmd(p.day)), description: p.description, type: p.type,
      amountText: signed(p.type, p.amount), category: p.categoryName, status: plan.status, reason: "reason" in plan ? plan.reason : null,
      confidence: "confidence" in plan ? plan.confidence : null, // % sure it is already recorded / a transfer
      match: plan.status === "MATCH" ? {
        dateLabel: fmtDay(parseYmd(plan.entry.day)), description: plan.entry.description, amountText: signed(plan.entry.type, plan.entry.amount),
        walletName: walletName(plan.entry.walletId), movesHere: plan.entry.walletId !== wallet.id,
        origin: plan.entry.kind === "transfer" ? "transfer" : ORIGIN[txById.get(plan.entry.id)!.source],
      } : null,
      transfer: plan.status === "TRANSFER" ? {
        from: p.type === "EXPENSE" ? wallet.name : walletName(plan.otherWalletId),
        to: p.type === "EXPENSE" ? walletName(plan.otherWalletId) : wallet.name,
        replaces: plan.mirror?.description ?? null,
      } : null,
    })),
  };
  if (input.dryRun) return { dryRun: true, ...summary };

  const toCreate = planned.filter((p) => p.action === "import");
  const net = sumPaisa(toCreate.map((r) => balanceEffect(r.type, r.amount)));
  const result = await prisma.$transaction(async (db) => {
    const batch = await db.importBatch.create({
      data: {
        userId, fileName: input.fileName, totalRows: summary.totalRows, imported: toCreate.length, duplicates: summary.counts.duplicate,
        matched: planned.filter((p) => p.action === "link" && p.plan.status === "MATCH" && p.plan.entry.kind === "entry").length,
        transfers: planned.filter((p) => p.action === "transfer").length,
      },
    });
    await db.transaction.createMany({
      data: toCreate.map((r) => ({
        userId, walletId: wallet.id, type: r.type, amount: r.amount, occurredAt: dhakaNoon(parseYmd(r.day)),
        description: r.description, categoryId: r.category.id, bucket: r.type === "INCOME" ? null : (r.category.bucket ?? "DISCRETIONARY"),
        method: defaultMethod(wallet), source: "IMPORT" as const, autoCategorized: r.auto, statementRef: r.key, importBatchId: batch.id,
      })),
    });
    await db.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: net } } });

    for (const p of planned) {
      if (p.action === "link" && p.plan.status === "MATCH" && p.plan.entry.kind === "entry") {
        // Tie the user's own entry to this line so the next import finds it at once. If it was saved in another
        // wallet (e.g. Cash instead of the card), the statement shows where the money really went: move it here.
        const entry = p.plan.entry;
        const moves = entry.walletId !== wallet.id;
        if (moves) {
          const effect = balanceEffect(entry.type, entry.amount);
          await db.wallet.update({ where: { id: entry.walletId }, data: { balance: { increment: -effect } } });
          await db.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: effect } } });
        }
        await db.transaction.update({
          where: { id: entry.id },
          data: { statementRef: p.key, ...(moves && { walletId: wallet.id, method: defaultMethod(wallet) }) },
        });
      }
      if (p.action === "transfer" && p.plan.status === "TRANSFER") {
        // The other side was already saved as spending or income: undo it, it is half of this transfer.
        const mirror = p.plan.mirror;
        if (mirror) {
          await db.wallet.update({ where: { id: mirror.walletId }, data: { balance: { increment: -balanceEffect(mirror.type, mirror.amount) } } });
          await db.transaction.delete({ where: { id: mirror.id } });
        }
        const out = p.type === "EXPENSE";
        await transfer(userId, {
          fromWalletId: out ? wallet.id : p.plan.otherWalletId, toWalletId: out ? p.plan.otherWalletId : wallet.id,
          amount: p.amount, note: p.description, date: p.day,
        }, db);
      }
    }
    return { batch, w: await db.wallet.findUniqueOrThrow({ where: { id: wallet.id } }) };
  });
  // Last check: anything in the statement's dates that still looks recorded twice opens the duplicate review.
  const review = await findDuplicates(userId, { from: days[0], to: days[days.length - 1] });
  return {
    dryRun: false, batchId: result.batch.id, imported: toCreate.length, linked: result.batch.matched, transfers: result.batch.transfers,
    wallet: toWalletDto(result.w), review, ...summary,
  };
}

// ── Duplicate review ──

/**
 * Entries that look like the same payment recorded twice, with how sure we are and why. Scans a date window
 * (default: the last 60 days) or, with transactionId, only the pairs of one entry (checked right after saving it).
 */
export async function findDuplicates(userId: string, opts: { from?: string; to?: string; transactionId?: string } = {}) {
  let from: Date, to: Date;
  if (opts.transactionId) {
    const tx = await repo.findTransaction(userId, opts.transactionId);
    if (!tx) throw notFound("Transaction");
    from = to = dhakaDay(tx.occurredAt);
  } else {
    to = opts.to ? parseYmd(opts.to) : today();
    from = opts.from ? parseYmd(opts.from) : addDays(to, -60);
  }
  // A twin can be up to MATCH_DAYS outside the window, so look that far beyond it.
  const [txs, kept] = await Promise.all([
    repo.findEntriesBetween(userId, dhakaStart(addDays(from, -MATCH_DAYS)), dhakaStart(addDays(to, MATCH_DAYS + 1))),
    repo.findKeptPairs(userId),
  ]);
  const byId = new Map(txs.map((t) => [t.id, t]));
  const pairs = findDuplicatePairs(txs.map(toLedgerEntry), kept)
    .filter((p) => !opts.transactionId || p.a.id === opts.transactionId || p.b.id === opts.transactionId);
  return {
    count: pairs.length,
    pairs: pairs.map((p) => ({
      key: pairKey(p.a.id, p.b.id),
      confidence: p.confidence,
      reason: p.reason,
      canMerge: mergeOrder(p.a, p.b) !== null,
      a: toTransactionDto(byId.get(p.a.id)!),
      b: toTransactionDto(byId.get(p.b.id)!),
    })),
  };
}

/** The user's answer to one pair: keep both (never ask again), delete one, or merge them into one. */
export async function resolveDuplicate(userId: string, input: ResolveDuplicateInput) {
  const found = await repo.findEntriesByIds(userId, [input.aId, input.bId]);
  if (found.length < 2) throw notFound("Transaction");
  const key = pairKey(input.aId, input.bId);

  if (input.action === "keep") {
    await prisma.duplicateReview.upsert({ where: { userId_pairKey: { userId, pairKey: key } }, create: { userId, pairKey: key }, update: {} });
    return { action: "keep", pairKey: key };
  }
  if (input.action === "delete") return { action: "delete", ...(await deleteTransaction(userId, input.deleteId!)) };

  // Merge: keep one entry, fold in what only the other had (note, a real category, its statement line), delete the other.
  const [a, b] = [input.aId, input.bId].map((id) => found.find((t) => t.id === id)!);
  const order = mergeOrder(toLedgerEntry(a), toLedgerEntry(b));
  if (!order) throw new ApiError(409, "Both entries are bill, debt or goal payments — delete one instead");
  const keep = order.keep.id === a.id ? a : b;
  const drop = order.keep.id === a.id ? b : a;
  const betterCategory = ["Other", "Other income"].includes(keep.category.name) && !["Other", "Other income"].includes(drop.category.name);
  // The statement shows where the money really went, so the kept entry moves to the dropped one's wallet with its line.
  const takesLine = drop.statementRef !== null && keep.statementRef === null;
  const moves = takesLine && drop.walletId !== keep.walletId;

  await prisma.$transaction(async (db) => {
    await db.wallet.update({ where: { id: drop.walletId }, data: { balance: { increment: -balanceEffect(drop.type, drop.amount) } } });
    await db.transaction.delete({ where: { id: drop.id } });
    if (moves) {
      const effect = balanceEffect(keep.type, keep.amount);
      await db.wallet.update({ where: { id: keep.walletId }, data: { balance: { increment: -effect } } });
      await db.wallet.update({ where: { id: drop.walletId }, data: { balance: { increment: effect } } });
    }
    await db.transaction.update({
      where: { id: keep.id },
      data: {
        note: keep.note ?? drop.note,
        ...(betterCategory && { categoryId: drop.categoryId, bucket: drop.bucket }),
        ...(takesLine && { statementRef: drop.statementRef, walletId: drop.walletId, method: drop.method }),
      },
    });
  });
  await emit({ name: "transaction.deleted", userId, transactionId: drop.id });
  return { action: "merge", kept: keep.id, removed: drop.id };
}

// ── Monthly summary (wallet hero + money buckets) ──

export async function monthSummary(userId: string, month = monthKey(today())) {
  const { start, end } = monthRange(month);
  const [rows, wallets] = await Promise.all([repo.findMonthRows(userId, dhakaStart(start), dhakaStart(end)), listWallets(userId)]);
  const split = monthSplit(rows);
  return {
    month,
    label: fmtMonth(start),
    income: toTaka(split.income),
    incomeText: formatBDT(split.income),
    spent: toTaka(split.spent),
    spentText: formatBDT(split.spent),
    surplus: toTaka(split.surplus),
    surplusText: formatBDT(split.surplus),
    buckets: split.buckets.map((b) => ({ bucket: b.bucket, label: BUCKET_LABEL[b.bucket], amount: toTaka(b.amount), amountText: formatBDT(b.amount), percent: b.percent })),
    wallets: { count: wallets.count, total: wallets.total, totalText: wallets.totalText },
  };
}

// ── Recurring entries (run daily by the cron job) ──

export async function runRecurring(asOf: Date = today()) {
  const due = await repo.findDueRecurring(asOf);
  const posted: { description: string; date: string; amountText: string }[] = [];
  for (const rule of due) {
    // Catch up every missed month, not just one.
    let next = rule.nextRunOn;
    while (next <= asOf) {
      await recordTransaction(
        rule.userId,
        { type: rule.type, amount: rule.amount, walletId: rule.walletId, description: rule.description, date: ymd(next), categoryId: rule.categoryId, method: rule.method },
        { source: "RECURRING", recurring: true, learn: false },
      );
      posted.push({ description: rule.description, date: ymd(next), amountText: formatBDT(rule.amount) });
      next = addMonths(next, 1, rule.dayOfMonth);
    }
    await prisma.recurringRule.update({ where: { id: rule.id }, data: { nextRunOn: next } });
  }
  return { asOf: ymd(asOf), rulesDue: due.length, posted };
}

// ── Managing recurring rules (salary, rent, auto-transfers) ──

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

export async function listRecurring(userId: string) {
  const rules = await prisma.recurringRule.findMany({
    where: { userId },
    include: { wallet: { select: { name: true } }, category: { select: { name: true, icon: true } } },
    orderBy: [{ active: "desc" }, { dayOfMonth: "asc" }],
  });
  return rules.map((r) => ({
    id: r.id,
    type: r.type,
    description: r.description,
    amountText: formatBDT(r.type === "INCOME" ? r.amount : -r.amount, { sign: true }),
    wallet: r.wallet.name,
    category: r.category,
    schedule: `Every month on the ${ordinal(r.dayOfMonth)}`,
    nextRun: r.active ? fmtDay(r.nextRunOn) : null,
    active: r.active,
  }));
}

/** Add a monthly rule without posting anything today (used for auto-transfers). */
export async function createRecurring(userId: string, input: { type: TxType; amount: Paisa; walletId: string; categoryId: string; description: string; dayOfMonth: number }) {
  const wallet = await repo.findWallet(userId, input.walletId);
  if (!wallet) throw notFound("Wallet");
  const category = await repo.findCategory(input.categoryId);
  if (!category) throw notFound("Category");
  if (category.kind !== input.type) throw new ApiError(400, `${category.name} is an ${category.kind.toLowerCase()} category`);
  const rule = await prisma.recurringRule.create({
    data: {
      userId, walletId: wallet.id, categoryId: category.id, type: input.type, amount: input.amount, description: input.description,
      method: defaultMethod(wallet), dayOfMonth: input.dayOfMonth, nextRunOn: firstRunOn(today(), input.dayOfMonth),
    },
  });
  return (await listRecurring(userId)).find((r) => r.id === rule.id)!;
}

/** Pause or resume a rule. Resuming starts again from the next due date (missed months are not back-filled). */
export async function setRecurringActive(userId: string, id: string, active: boolean) {
  const rule = await prisma.recurringRule.findFirst({ where: { id, userId } });
  if (!rule) throw notFound("Recurring rule");
  await prisma.recurringRule.update({
    where: { id },
    data: { active, nextRunOn: active && !rule.active ? firstRunOn(today(), rule.dayOfMonth) : undefined },
  });
  return (await listRecurring(userId)).find((r) => r.id === id)!;
}

export async function deleteRecurring(userId: string, id: string) {
  const rule = await prisma.recurringRule.findFirst({ where: { id, userId } });
  if (!rule) throw notFound("Recurring rule");
  await prisma.recurringRule.delete({ where: { id } }); // entries already posted stay in the history
  return { deleted: id, description: rule.description };
}

// ── Totals other modules read (the tracker is the hub) ──

/** Spending in some buckets between two days (from inclusive, to exclusive). */
export async function bucketTotal(userId: string, buckets: Bucket[], from: Date, to: Date): Promise<Paisa> {
  const r = await prisma.transaction.aggregate({
    where: { userId, type: "EXPENSE", bucket: { in: buckets }, occurredAt: { gte: dhakaStart(from), lt: dhakaStart(to) } },
    _sum: { amount: true },
  });
  return r._sum.amount ?? 0n;
}

/** Every expense ever recorded in one category, e.g. all "Emergency fund" transfers. */
export async function categoryTotal(userId: string, categoryName: string): Promise<Paisa> {
  const r = await prisma.transaction.aggregate({ where: { userId, type: "EXPENSE", category: { name: categoryName } }, _sum: { amount: true } });
  return r._sum.amount ?? 0n;
}

export async function categoryByName(name: string) {
  const c = await repo.findCategoryByName(name);
  if (!c) throw new ApiError(500, `Reference category "${name}" is missing — run the seed`);
  return { id: c.id, name: c.name, kind: c.kind, bucket: c.bucket };
}

/** Next expected income day (from recurring income rules), else the 1st of next month. */
export async function nextIncomeDate(userId: string): Promise<Date> {
  const rule = await repo.findNextIncomeRule(userId, today());
  return rule ? rule.nextRunOn : addMonths(today(), 1, 1);
}

/** Total spendable money across all wallets, in paisa (bills balance check uses this). */
export async function walletTotal(userId: string): Promise<{ total: Paisa; names: string[] }> {
  const wallets = await repo.findWallets(userId);
  return { total: sumPaisa(wallets.map((w) => w.balance)), names: wallets.map((w) => w.name) };
}

// ── Transfers between the user's own wallets (not income, not spending) ──

/**
 * Move money from one of the user's wallets to another, e.g. bank → "Household tab" when paying a shared bill.
 * Both balances change in one DB transaction.
 */
export async function transfer(userId: string, input: { fromWalletId: string; toWalletId: string; amount: Paisa; note: string; date?: string }, db?: Db) {
  if (input.fromWalletId === input.toWalletId) throw new ApiError(400, "Pick two different wallets");
  const [from, to] = await Promise.all([repo.findWallet(userId, input.fromWalletId), repo.findWallet(userId, input.toWalletId)]);
  if (!from || !to) throw notFound("Wallet");
  const occurredAt = dhakaNoon(input.date ? parseYmd(input.date) : today());
  const run = async (d: Db) => {
    await d.wallet.update({ where: { id: from.id }, data: { balance: { decrement: input.amount } } });
    await d.wallet.update({ where: { id: to.id }, data: { balance: { increment: input.amount } } });
    return d.walletTransfer.create({ data: { userId, fromWalletId: from.id, toWalletId: to.id, amount: input.amount, note: input.note, occurredAt } });
  };
  const row = db ? await run(db) : await prisma.$transaction(run);
  return { id: row.id, from: from.name, to: to.name, amountText: formatBDT(input.amount), note: input.note };
}

/** Reverse a transfer (both balances move back) and delete it. */
export async function undoTransfer(userId: string, id: string) {
  const t = await prisma.walletTransfer.findFirst({ where: { id, userId } });
  if (!t) return null;
  await prisma.$transaction([
    prisma.wallet.update({ where: { id: t.fromWalletId }, data: { balance: { increment: t.amount } } }),
    prisma.wallet.update({ where: { id: t.toWalletId }, data: { balance: { decrement: t.amount } } }),
    prisma.walletTransfer.delete({ where: { id } }),
  ]);
  return { undone: id };
}

export const HOUSEHOLD_TAB = "Household tab";

/**
 * The user's "Household tab" wallet (created the first time). Its balance is their net position in the household:
 * positive = housemates owe them, negative = they owe. It is hidden from the normal wallet list.
 */
export async function householdTab(userId: string) {
  const existing = await prisma.wallet.findFirst({ where: { userId, type: "HOUSEHOLD" } });
  if (existing) return existing;
  return prisma.wallet.create({ data: { userId, name: HOUSEHOLD_TAB, type: "HOUSEHOLD", label: "Shared with your household", sortOrder: 99 } });
}

/** Every income/expense row between two days with its category name — the cash-flow analysis reads these. */
export async function flowRows(userId: string, from: Date, to: Date) {
  const rows = await prisma.transaction.findMany({
    where: { userId, occurredAt: { gte: dhakaStart(from), lt: dhakaStart(to) } },
    select: { id: true, type: true, amount: true, bucket: true, occurredAt: true, description: true, source: true, category: { select: { name: true } } },
    orderBy: { occurredAt: "asc" },
  });
  return rows.map((r) => ({ id: r.id, type: r.type, amount: r.amount, bucket: r.bucket as string | null, category: r.category.name, description: r.description, source: r.source, day: dhakaDay(r.occurredAt) }));
}

/** Average expense per transaction in a category over the last `days` days (the "unusually large" alert compares against it). */
export async function categoryAverage(userId: string, categoryName: string, days = 90, excludeId?: string): Promise<Paisa> {
  const r = await prisma.transaction.aggregate({
    where: { userId, type: "EXPENSE", category: { name: categoryName }, id: excludeId ? { not: excludeId } : undefined, occurredAt: { gte: dhakaStart(addDays(today(), -days)) } },
    _avg: { amount: true },
  });
  const avg = r._avg.amount;
  return avg === null ? 0n : BigInt(Math.round(Number(avg)));
}

/** One transaction with its category name (for the real-time alert check). */
export async function transactionFacts(userId: string, id: string) {
  const tx = await prisma.transaction.findFirst({ where: { id, userId }, select: { id: true, type: true, amount: true, description: true, category: { select: { name: true } } } });
  return tx ? { id: tx.id, type: tx.type, amount: tx.amount, description: tx.description, category: tx.category.name } : null;
}

/** Expenses per category name between two days (from inclusive, to exclusive) — budget-versus-actual reads this. */
export async function spendingByCategory(userId: string, from: Date, to: Date, buckets?: Bucket[]): Promise<Record<string, Paisa>> {
  const rows = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: { userId, type: "EXPENSE", occurredAt: { gte: dhakaStart(from), lt: dhakaStart(to) }, bucket: buckets ? { in: buckets } : undefined },
    _sum: { amount: true },
  });
  const names = new Map((await repo.findCategories()).map((c) => [c.id, c.name]));
  return Object.fromEntries(rows.map((r) => [names.get(r.categoryId) ?? "Other", r._sum.amount ?? 0n]));
}

/** Expenses in these categories between two days (for spotting a bill paid straight from Transactions). */
export async function expensesIn(userId: string, categoryIds: string[], from: Date, to: Date) {
  const rows = await prisma.transaction.findMany({
    where: { userId, type: "EXPENSE", categoryId: { in: categoryIds }, occurredAt: { gte: dhakaStart(from), lt: dhakaStart(to) } },
    select: { id: true, categoryId: true, amount: true, occurredAt: true },
    orderBy: { occurredAt: "asc" },
  });
  return rows.map((r) => ({ id: r.id, categoryId: r.categoryId, amount: r.amount, day: dhakaDay(r.occurredAt) }));
}

/**
 * Total income or expenses between two days. `only` / `exclude` pick categories by name,
 * e.g. festival bonuses are left out of regular income because they are ring-fenced.
 */
export async function totalBetween(userId: string, type: TxType, from: Date, to: Date, filter: { only?: string[]; exclude?: string[] } = {}): Promise<Paisa> {
  const name = filter.only ? { in: filter.only } : filter.exclude ? { notIn: filter.exclude } : undefined;
  const r = await prisma.transaction.aggregate({
    where: { userId, type, occurredAt: { gte: dhakaStart(from), lt: dhakaStart(to) }, category: name ? { name } : undefined },
    _sum: { amount: true },
  });
  return r._sum.amount ?? 0n;
}
