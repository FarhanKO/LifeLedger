// Member 4 · Shifat — Household Collaboration & Remittance Tracker.
// Money model: every member has a "Household tab" wallet. The payer moves the full bill from a real wallet into
// their tab; each member's share is an expense from their own tab. So a tab's balance is that member's net position
// (positive = the others owe them) and all tabs add up to zero. Settling up moves real money back.
import type { HouseholdMember } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/server/core/http";
import { formatBDT, percent, sumPaisa, toPaisa, toTaka, type Paisa } from "@/server/core/money";
import { dhakaDay, fmtDay, fmtMonth, monthKey, monthRange, now, parseYmd, today, ymd } from "@/server/core/time";
import { prisma } from "@/server/infra/db";
import { ratesFor } from "@/server/infra/fx";
import * as debt from "@/server/modules/debt/service";
import * as emergency from "@/server/modules/emergency/service";
import * as goals from "@/server/modules/goals/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as tracker from "@/server/modules/tracker/service";
import { byCurrency, cashOutOptions, equalPercents, incomePercents, rankChannels, receivesRemittance, remittanceYield, settleUp, splitByPercent, type FeeRow } from "./rules";

const ROLE_LABEL: Record<string, string> = { OWNER: "Owner", CONTRIBUTOR: "Contributor", VIEWER: "Viewer" };
const SPLIT_LABEL: Record<string, string> = { EQUAL: "Split equally", PERCENT: "Custom %", INCOME: "By income" };

// ── Membership ──

/** The user's active membership (one household per user), or null. */
async function membership(userId: string) {
  return prisma.householdMember.findFirst({ where: { userId, status: "ACTIVE" } });
}

async function requireMember(userId: string, roles: string[] = ["OWNER", "CONTRIBUTOR", "VIEWER"]) {
  const m = await membership(userId);
  if (!m) throw new ApiError(404, "You are not in a household yet");
  if (!roles.includes(m.role)) throw new ApiError(403, `Only ${roles.map((r) => ROLE_LABEL[r].toLowerCase()).join(" or ")}s can do this`);
  return m;
}

async function log(householdId: string, actor: string, text: string) {
  await prisma.householdActivity.create({ data: { householdId, actor, text, createdAt: now() } });
}

async function userEmail(userId: string) {
  return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } });
}

/** Start a household; the creator is its Owner and gets a Household tab. */
export async function create(userId: string, name: string) {
  if (await membership(userId)) throw new ApiError(409, "You are already in a household");
  const me = await userEmail(userId);
  const tab = await tracker.householdTab(userId);
  const h = await prisma.household.create({
    data: { name, members: { create: { userId, email: me.email, name: me.name, role: "OWNER", status: "ACTIVE", tabWalletId: tab.id, joinedAt: now() } } },
  });
  await log(h.id, me.name, `created ${name}`);
  return overview(userId);
}

/** Invite someone by email (Owner only). If they already have an account they see the invite on their Household page. */
export async function invite(userId: string, input: { email: string; name: string; role: string }) {
  const owner = await requireMember(userId, ["OWNER"]);
  const email = input.email.toLowerCase();
  if (await prisma.householdMember.findUnique({ where: { householdId_email: { householdId: owner.householdId, email } } })) throw new ApiError(409, `${email} is already invited`);
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  await prisma.householdMember.create({ data: { householdId: owner.householdId, userId: existing?.id ?? null, email, name: input.name, role: input.role, status: "INVITED", invitedAt: now() } });
  await log(owner.householdId, owner.name, `invited ${input.name} as ${ROLE_LABEL[input.role]}`);
  return overview(userId);
}

/** Invites waiting for this user. */
export async function invitations(userId: string) {
  const me = await userEmail(userId);
  const rows = await prisma.householdMember.findMany({ where: { email: me.email.toLowerCase(), status: "INVITED" }, include: { household: { include: { members: { where: { role: "OWNER" } } } } } });
  return rows.map((r) => ({ id: r.id, household: r.household.name, role: ROLE_LABEL[r.role], invitedBy: r.household.members[0]?.name ?? "", invitedOn: fmtDay(dhakaDay(r.invitedAt)) }));
}

export async function respond(userId: string, memberId: string, accept: boolean) {
  const me = await userEmail(userId);
  const row = await prisma.householdMember.findFirst({ where: { id: memberId, email: me.email.toLowerCase(), status: "INVITED" } });
  if (!row) throw notFound("Invitation");
  if (accept && (await membership(userId))) throw new ApiError(409, "Leave your current household first");
  const tab = accept ? await tracker.householdTab(userId) : null;
  await prisma.householdMember.update({ where: { id: memberId }, data: accept ? { status: "ACTIVE", userId, tabWalletId: tab!.id, joinedAt: now() } : { status: "DECLINED" } });
  await log(row.householdId, row.name, accept ? "joined the household" : "declined the invitation");
  return accept ? overview(userId) : { declined: memberId };
}

export async function setRole(userId: string, memberId: string, role: string) {
  const owner = await requireMember(userId, ["OWNER"]);
  const m = await prisma.householdMember.findFirst({ where: { id: memberId, householdId: owner.householdId } });
  if (!m) throw notFound("Member");
  if (m.id === owner.id) throw new ApiError(400, "You can't change your own role");
  await prisma.householdMember.update({ where: { id: memberId }, data: { role } });
  await log(owner.householdId, owner.name, `made ${m.name} a ${ROLE_LABEL[role]}`);
  return overview(userId);
}

/** Remove a member (Owner) or leave (anyone). A member with an open balance must settle up first. */
export async function removeMember(userId: string, memberId: string) {
  const me = await requireMember(userId);
  const m = await prisma.householdMember.findFirst({ where: { id: memberId, householdId: me.householdId } });
  if (!m) throw notFound("Member");
  if (m.id !== me.id && me.role !== "OWNER") throw new ApiError(403, "Only the owner can remove members");
  if (m.role === "OWNER") throw new ApiError(400, "The owner can't leave; delete the household instead");
  if (m.tabWalletId) {
    const tab = await prisma.wallet.findUnique({ where: { id: m.tabWalletId } });
    if (tab && tab.balance !== 0n) throw new ApiError(409, `${m.name} has an open balance of ${formatBDT(tab.balance, { sign: true })} — settle up first`);
  }
  await prisma.householdMember.delete({ where: { id: memberId } });
  await log(me.householdId, me.name, m.id === me.id ? "left the household" : `removed ${m.name}`);
  return { removed: memberId };
}

/** Which of my own items the household can see (privacy: nothing is shared unless the member turns it on). */
export async function setVisibility(userId: string, visible: string[]) {
  const me = await requireMember(userId);
  await prisma.householdMember.update({ where: { id: me.id }, data: { visible } });
  return overview(userId);
}

// ── Overview ──

async function tabBalances(members: HouseholdMember[]) {
  const ids = members.map((m) => m.tabWalletId).filter((x): x is string => Boolean(x));
  const tabs = await prisma.wallet.findMany({ where: { id: { in: ids } } });
  return new Map(members.map((m) => [m.id, tabs.find((t) => t.id === m.tabWalletId)?.balance ?? 0n]));
}

/** What each member chose to share, read live from their own modules. */
async function sharedView(m: HouseholdMember) {
  if (!m.userId) return [];
  const items: { key: string; label: string; value: string }[] = [];
  if (m.visible.includes("income")) items.push({ key: "income", label: "Income this month", value: (await tracker.monthSummary(m.userId)).incomeText });
  if (m.visible.includes("emergencyFund")) {
    const f = await emergency.overview(m.userId).catch(() => null);
    if (f) items.push({ key: "emergencyFund", label: "Emergency fund", value: `${f.savedText} · ${f.savedPercent}%` });
  }
  if (m.visible.includes("goals")) {
    const g = await goals.progress(m.userId);
    items.push({ key: "goals", label: "Goals", value: g.length ? g.map((x) => `${x.name} ${percent(x.saved, x.target)}%`).join(" · ") : "No goals" });
  }
  if (m.visible.includes("debts")) items.push({ key: "debts", label: "Debts", value: (await debt.list(m.userId)).totals.owedText });
  if (m.visible.includes("budget")) items.push({ key: "budget", label: "Spent this month", value: (await tracker.monthSummary(m.userId)).spentText });
  return items;
}

export async function overview(userId: string) {
  const me = await membership(userId);
  if (!me) return { household: null, invitations: await invitations(userId) };
  const h = await prisma.household.findUniqueOrThrow({
    where: { id: me.householdId },
    include: {
      members: { orderBy: { invitedAt: "asc" } },
      expenses: { orderBy: { spentOn: "desc" }, take: 30, include: { shares: true } },
      budgetLines: { orderBy: { categoryName: "asc" } },
      goals: { include: { contributions: true }, orderBy: { targetDate: "asc" } },
      activity: { orderBy: { createdAt: "desc" }, take: 12 },
      settlements: { orderBy: { settledOn: "desc" }, take: 10 },
    },
  });
  const active = h.members.filter((m) => m.status === "ACTIVE");
  const balances = await tabBalances(active);
  const nameOf = (id: string) => h.members.find((m) => m.id === id)?.name ?? "Former member";
  const suggestions = settleUp(active.map((m) => ({ memberId: m.id, balance: balances.get(m.id) ?? 0n })));

  // Shared budget: this month's shared spending per category vs the limits the household set.
  const { start, end } = monthRange(monthKey(today()));
  const monthExpenses = await prisma.sharedExpense.findMany({ where: { householdId: h.id, spentOn: { gte: start, lt: end } } });
  const spentBy = (cat: string) => sumPaisa(monthExpenses.filter((e) => e.categoryName === cat).map((e) => e.amount));

  return {
    household: {
      id: h.id, name: h.name, month: fmtMonth(start),
      me: { id: me.id, role: me.role, roleLabel: ROLE_LABEL[me.role], visible: me.visible, canEdit: me.role !== "VIEWER", isOwner: me.role === "OWNER" },
      members: await Promise.all(h.members.map(async (m) => {
        const bal = balances.get(m.id) ?? 0n;
        return {
          id: m.id, name: m.name, email: m.email, role: m.role, roleLabel: ROLE_LABEL[m.role], status: m.status, isMe: m.id === me.id,
          balance: toTaka(bal), balanceText: formatBDT(bal, { sign: true }),
          balanceLabel: bal > 0n ? `is owed ${formatBDT(bal)}` : bal < 0n ? `owes ${formatBDT(-bal)}` : "settled",
          shared: m.status === "ACTIVE" ? await sharedView(m) : [],
        };
      })),
      settleUp: suggestions.map((s) => ({ from: s.from, fromName: nameOf(s.from), to: s.to, toName: nameOf(s.to), amount: toTaka(s.amount), amountText: formatBDT(s.amount), mine: s.from === me.id })),
      expenses: h.expenses.map((e) => ({
        id: e.id, title: e.title, categoryName: e.categoryName, amountText: formatBDT(e.amount), date: ymd(e.spentOn), dateLabel: fmtDay(e.spentOn),
        paidBy: nameOf(e.paidById), splitLabel: SPLIT_LABEL[e.splitRule], canDelete: e.paidById === me.id || me.role === "OWNER",
        shares: e.shares.map((s) => ({ name: nameOf(s.memberId), percent: s.percentX100 / 100, amountText: formatBDT(s.amount) })),
      })),
      budget: h.budgetLines.map((l) => {
        const spent = spentBy(l.categoryName);
        return { id: l.id, categoryName: l.categoryName, limitText: formatBDT(l.monthlyLimit), spentText: formatBDT(spent), percent: percent(spent, l.monthlyLimit), over: spent > l.monthlyLimit };
      }),
      goals: h.goals.map((g) => {
        const saved = sumPaisa(g.contributions.map((c) => c.amount));
        return {
          id: g.id, name: g.name, targetText: formatBDT(g.target), savedText: formatBDT(saved), percent: Math.min(100, percent(saved, g.target)), dateLabel: fmtMonth(g.targetDate),
          byMember: active.map((m) => ({ name: m.name, amountText: formatBDT(sumPaisa(g.contributions.filter((c) => c.memberId === m.id).map((c) => c.amount))) })),
        };
      }),
      settlements: h.settlements.map((s) => ({ id: s.id, text: `${nameOf(s.fromMemberId)} paid ${nameOf(s.toMemberId)} ${formatBDT(s.amount)}`, dateLabel: fmtDay(s.settledOn) })),
      activity: h.activity.map((a) => ({ id: a.id, text: `${a.actor} ${a.text}`, when: fmtDay(dhakaDay(a.createdAt)) })),
    },
    invitations: await invitations(userId),
  };
}

// ── Shared expenses ──

/** Monthly income per member for the income-proportional split: their assessment's safe baseline. */
async function incomesOf(members: HouseholdMember[]) {
  return Promise.all(members.map(async (m) => (m.userId ? ((await onboarding.planningInputs(m.userId))?.safeBaseline ?? 0n) : 0n)));
}

/** Add a shared expense paid by me and split it. Every member's share appears in their own tracker. */
export async function addExpense(userId: string, input: { title: string; categoryName: string; amount: Paisa; spentOn?: string; walletId: string; splitRule: string; percents?: Record<string, number> }) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  const category = await tracker.categoryByName(input.categoryName);
  if (category.kind !== "EXPENSE") throw new ApiError(400, "Pick an expense category");
  const members = await prisma.householdMember.findMany({ where: { householdId: me.householdId, status: "ACTIVE" }, orderBy: { invitedAt: "asc" } });

  let percents: number[];
  if (input.splitRule === "EQUAL") percents = equalPercents(members.length);
  else if (input.splitRule === "INCOME") percents = incomePercents(await incomesOf(members));
  else {
    percents = members.map((m) => Math.round((input.percents?.[m.id] ?? 0) * 100));
    if (percents.reduce((a, b) => a + b, 0) !== 10_000) throw new ApiError(400, "Custom percentages must add up to 100%");
  }
  const shares = splitByPercent(input.amount, percents);
  const day = input.spentOn ? parseYmd(input.spentOn) : today();

  // 1) The payer's real wallet pays the whole bill into their Household tab.
  const myTab = await tracker.householdTab(userId);
  const moved = await tracker.transfer(userId, { fromWalletId: input.walletId, toWalletId: myTab.id, amount: input.amount, note: `Paid "${input.title}" for the household`, date: ymd(day) });
  const expense = await prisma.sharedExpense.create({
    data: { householdId: me.householdId, paidById: me.id, title: input.title, categoryName: category.name, amount: input.amount, spentOn: day, splitRule: input.splitRule, transferId: moved.id },
  });
  // 2) Each member's share is an expense from their own tab (it shows in their tracker, budget and cash flow).
  for (const [i, m] of members.entries()) {
    if (shares[i] === 0n || !m.userId) continue;
    const tab = await tracker.householdTab(m.userId);
    const rec = await tracker.recordTransaction(
      m.userId,
      { type: "EXPENSE", amount: shares[i], walletId: tab.id, categoryId: category.id, date: ymd(day), description: `${input.title} (household share)`, note: `Paid by ${me.name}` },
      { learn: false },
    );
    await prisma.expenseShare.create({ data: { expenseId: expense.id, memberId: m.id, percentX100: percents[i], amount: shares[i], transactionId: rec.transaction.id } });
  }
  await log(me.householdId, me.name, `added ${input.title} (${formatBDT(input.amount)}, ${SPLIT_LABEL[input.splitRule].toLowerCase()})`);
  return overview(userId);
}

/** Delete a shared expense (payer or owner): every member's share and the payer's transfer are reversed. */
export async function deleteExpense(userId: string, id: string) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  const e = await prisma.sharedExpense.findFirst({ where: { id, householdId: me.householdId }, include: { shares: { include: { member: true } } } });
  if (!e) throw notFound("Shared expense");
  if (e.paidById !== me.id && me.role !== "OWNER") throw new ApiError(403, "Only the payer or the owner can delete this");
  for (const s of e.shares) {
    if (s.transactionId && s.member.userId) await tracker.deleteTransaction(s.member.userId, s.transactionId).catch(() => null);
  }
  const payer = await prisma.householdMember.findUnique({ where: { id: e.paidById } });
  if (e.transferId && payer?.userId) await tracker.undoTransfer(payer.userId, e.transferId);
  await prisma.sharedExpense.delete({ where: { id } });
  await log(me.householdId, me.name, `deleted ${e.title}`);
  return overview(userId);
}

/** Pay a housemate back: real money leaves my wallet and arrives in theirs; both tabs move towards zero. */
export async function settle(userId: string, input: { toMemberId: string; amount: Paisa; walletId: string }) {
  const me = await requireMember(userId);
  const to = await prisma.householdMember.findFirst({ where: { id: input.toMemberId, householdId: me.householdId, status: "ACTIVE" } });
  if (!to?.userId) throw notFound("Member");
  if (to.id === me.id) throw new ApiError(400, "You can't settle with yourself");
  const myTab = await tracker.householdTab(userId);
  if (myTab.balance >= 0n) throw new ApiError(400, "You don't owe anything right now");
  if (input.amount > -myTab.balance) throw new ApiError(400, `You owe ${formatBDT(-myTab.balance)} in total`);

  await tracker.transfer(userId, { fromWalletId: input.walletId, toWalletId: myTab.id, amount: input.amount, note: `Paid ${to.name} back (household)` });
  const theirTab = await tracker.householdTab(to.userId);
  const theirWallets = await tracker.listWallets(to.userId);
  if (theirWallets.wallets.length) {
    await tracker.transfer(to.userId, { fromWalletId: theirTab.id, toWalletId: theirWallets.wallets[0].id, amount: input.amount, note: `${me.name} paid you back (household)` });
  }
  await prisma.settlement.create({ data: { householdId: me.householdId, fromMemberId: me.id, toMemberId: to.id, amount: input.amount, settledOn: today() } });
  await log(me.householdId, me.name, `paid ${to.name} back ${formatBDT(input.amount)}`);
  return overview(userId);
}

// ── Shared budget and goals ──

export async function setBudgetLine(userId: string, input: { categoryName: string; monthlyLimit: Paisa }) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  await tracker.categoryByName(input.categoryName);
  await prisma.householdBudgetLine.upsert({
    where: { householdId_categoryName: { householdId: me.householdId, categoryName: input.categoryName } },
    create: { householdId: me.householdId, categoryName: input.categoryName, monthlyLimit: input.monthlyLimit },
    update: { monthlyLimit: input.monthlyLimit },
  });
  await log(me.householdId, me.name, `set the ${input.categoryName} budget to ${formatBDT(input.monthlyLimit)}`);
  return overview(userId);
}

export async function deleteBudgetLine(userId: string, id: string) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  const line = await prisma.householdBudgetLine.findFirst({ where: { id, householdId: me.householdId } });
  if (!line) throw notFound("Budget line");
  await prisma.householdBudgetLine.delete({ where: { id } });
  return overview(userId);
}

export async function createSharedGoal(userId: string, input: { name: string; target: Paisa; targetDate: string }) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  await prisma.sharedGoal.create({ data: { householdId: me.householdId, name: input.name, target: input.target, targetDate: parseYmd(input.targetDate) } });
  await log(me.householdId, me.name, `created the shared goal ${input.name}`);
  return overview(userId);
}

export async function deleteSharedGoal(userId: string, id: string) {
  const me = await requireMember(userId, ["OWNER"]);
  const g = await prisma.sharedGoal.findFirst({ where: { id, householdId: me.householdId } });
  if (!g) throw notFound("Shared goal");
  await prisma.sharedGoal.delete({ where: { id } });
  return overview(userId);
}

/** A member puts money into a shared goal: it leaves their wallet as a goal contribution in their own tracker. */
export async function contributeShared(userId: string, goalId: string, input: { amount: Paisa; walletId: string }) {
  const me = await requireMember(userId, ["OWNER", "CONTRIBUTOR"]);
  const g = await prisma.sharedGoal.findFirst({ where: { id: goalId, householdId: me.householdId } });
  if (!g) throw notFound("Shared goal");
  const category = await tracker.categoryByName(goals.GOAL_CATEGORY);
  const rec = await tracker.recordTransaction(userId, { type: "EXPENSE", amount: input.amount, walletId: input.walletId, categoryId: category.id, bucket: "GOALS", description: `${g.name} (shared goal)` }, { learn: false });
  await prisma.sharedGoalContribution.create({ data: { goalId, memberId: me.id, amount: input.amount, madeOn: today(), transactionId: rec.transaction.id } });
  await log(me.householdId, me.name, `added ${formatBDT(input.amount)} to ${g.name}`);
  return overview(userId);
}

// ── Remittance Yield Tracker ──

/** Today's market rates (cached once a day from the ExchangeRate API, or the fixture). */
export async function rates() {
  const t = today();
  const r = await ratesFor(t, true);
  return { day: ymd(t), source: r.source, rates: Object.entries(r.rates).map(([currency, x]) => ({ currency, rate: x / 10_000, text: `৳${(x / 10_000).toFixed(2)}` })) };
}

/** "USD 1,205.50" from cents. */
const foreignText = (currency: string, cents: bigint) => `${currency} ${(Number(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

/** Show the Remittance part of the Income page? (assessment says "Remittance", or transfers already recorded) */
export async function getsRemittance(userId: string) {
  const [answers, transfers] = await Promise.all([onboarding.latestAnswers(userId), prisma.remittance.count({ where: { userId } })]);
  return receivesRemittance({ sources: answers?.answers.income.sources ?? [], transfers });
}

export async function remittances(userId: string) {
  const rows = await prisma.remittance.findMany({ where: { userId }, orderBy: { receivedOn: "desc" } });
  const wallets = await tracker.listWallets(userId);
  const list = rows.map((r) => {
    const y = remittanceYield({ foreignCents: r.foreignCents, creditedBdt: r.creditedBdt, fees: r.fees, marketRateX10000: r.marketRateX10000, incentiveCredited: r.incentiveCredited });
    return {
      id: r.id, currency: r.currency, foreignText: foreignText(r.currency, r.foreignCents),
      channel: r.channel, channelName: r.channelName, dateLabel: fmtDay(r.receivedOn), wallet: wallets.wallets.find((w) => w.id === r.walletId)?.name ?? "—",
      marketRate: r.marketRateX10000 / 10_000, creditedRate: Math.round(y.creditedRate * 100) / 100,
      marketText: formatBDT(y.market), creditedText: formatBDT(r.creditedBdt), feesText: formatBDT(r.fees), spreadText: formatBDT(y.spread),
      incentiveText: formatBDT(y.incentive), netText: formatBDT(y.net), net: y.net, yieldPct: y.yieldPct, linked: r.linked,
    };
  });
  const ranking = rankChannels(list.map((l) => ({ channelName: l.channelName, yieldPct: l.yieldPct, net: l.net })));
  const lost = sumPaisa(rows.map((r) => {
    const y = remittanceYield({ foreignCents: r.foreignCents, creditedBdt: r.creditedBdt, fees: r.fees, marketRateX10000: r.marketRateX10000, incentiveCredited: false });
    return y.spread + r.fees;
  }));
  const totalNet = sumPaisa(list.map((l) => l.net));
  // One box per currency (USD, EUR, SAR…). "Lost" = exchange-rate spread + fees, before the incentive.
  const currencies = byCurrency(rows.map((r, i) => {
    const y = remittanceYield({ foreignCents: r.foreignCents, creditedBdt: r.creditedBdt, fees: r.fees, marketRateX10000: r.marketRateX10000, incentiveCredited: r.incentiveCredited });
    return { currency: r.currency, foreignCents: r.foreignCents, market: y.market, net: y.net, lost: y.spread + r.fees, yieldPct: list[i].yieldPct, channelName: r.channelName };
  }));
  return {
    totals: { count: rows.length, netText: formatBDT(totalNet), lostText: formatBDT(lost) },
    currencies: currencies.map((c) => ({
      currency: c.currency, count: c.count, foreignText: foreignText(c.currency, c.foreignCents), netText: formatBDT(c.net), lostText: formatBDT(c.lost),
      avgYield: c.avgYield, yourRate: c.yourRate, marketRate: c.marketRate, bestChannel: c.bestChannel,
      // Every transfer in this currency, newest first; the page shows 3 and loads the rest with "Load more".
      latest: list.filter((l) => l.currency === c.currency).map((l) => ({ id: l.id, foreignText: l.foreignText, channelName: l.channelName, dateLabel: l.dateLabel, netText: l.netText, yieldPct: l.yieldPct })),
    })),
    ranking: ranking.map((r, i) => ({ ...r, netText: formatBDT(r.net), best: i === 0 })),
    advice: ranking.length > 1
      ? `${ranking[0].channelName} gave you ${Math.round((ranking[0].avgYield - ranking.at(-1)!.avgYield) * 10) / 10}% more than ${ranking.at(-1)!.channelName} on average — prefer it for the next transfer.`
      : null,
    remittances: list.map(({ net, ...rest }) => ({ ...rest, net: toTaka(net) })),
  };
}

/** Record a foreign inflow. The day's market rate is stored with it; the income goes to the tracker unless it is already there. */
export async function addRemittance(userId: string, input: { currency: string; amount: number; channel: string; channelName: string; creditedBdt: Paisa; fees: Paisa; incentiveCredited: boolean; receivedOn?: string; walletId: string; linkTransactionId?: string }) {
  const day = input.receivedOn ? parseYmd(input.receivedOn) : today();
  const { rates: r } = await ratesFor(day, ymd(day) === ymd(today()));
  const foreignCents = BigInt(Math.round(input.amount * 100));
  let transactionId = input.linkTransactionId ?? null;
  if (transactionId) {
    await tracker.getTransaction(userId, transactionId); // must be the user's own
  } else {
    const category = await tracker.categoryByName("Remittance");
    const y = remittanceYield({ foreignCents, creditedBdt: input.creditedBdt, fees: input.fees, marketRateX10000: r[input.currency], incentiveCredited: input.incentiveCredited });
    const rec = await tracker.recordTransaction(userId, { type: "INCOME", amount: y.net, walletId: input.walletId, categoryId: category.id, date: ymd(day), description: `${input.channelName} remittance (${input.currency} ${input.amount})` }, { learn: false });
    transactionId = rec.transaction.id;
  }
  await prisma.remittance.create({
    data: {
      userId, receivedById: userId, currency: input.currency, foreignCents, channel: input.channel, channelName: input.channelName,
      creditedBdt: input.creditedBdt, fees: input.fees, marketRateX10000: r[input.currency], incentiveCredited: input.incentiveCredited,
      receivedOn: day, walletId: input.walletId, transactionId, linked: Boolean(input.linkTransactionId),
    },
  });
  return remittances(userId);
}

/** Delete a remittance; an income recorded here is removed from the tracker too (a linked one is kept). */
export async function deleteRemittance(userId: string, id: string) {
  const r = await prisma.remittance.findFirst({ where: { id, userId } });
  if (!r) throw notFound("Remittance");
  if (r.transactionId && !r.linked) await tracker.deleteTransaction(userId, r.transactionId).catch(() => null);
  await prisma.remittance.delete({ where: { id } });
  return remittances(userId);
}

/** Recent incomes that could be a remittance (to link instead of entering them twice). */
export async function linkableIncomes(userId: string) {
  const linked = new Set((await prisma.remittance.findMany({ where: { userId }, select: { transactionId: true } })).map((r) => r.transactionId));
  const list = await tracker.listTransactions(userId, { type: "INCOME", limit: 20 } as Parameters<typeof tracker.listTransactions>[1]);
  return list.transactions.filter((t) => !linked.has(t.id)).map((t) => ({ id: t.id, label: `${t.dateLabel} · ${t.description} · ${t.amountText}`, walletId: t.wallet.id }));
}

// ── MFS cash-out optimizer ──

async function feeTable(): Promise<FeeRow[]> {
  const rows = await prisma.mfsFee.findMany({ orderBy: [{ provider: "asc" }, { sortOrder: "asc" }] });
  return rows.map((r) => ({ provider: r.provider, method: r.method, upTo: r.upTo, rateBps: r.rateBps, fixed: r.fixed }));
}

const METHOD_LABEL: Record<string, string> = { AGENT: "Agent cash-out", ATM: "ATM", BANK_TRANSFER: "Transfer to bank" };
const METHOD_IN_SENTENCE: Record<string, string> = { AGENT: "agent cash-out", ATM: "ATM", BANK_TRANSFER: "transfer to bank" };

/** The cheapest way to cash out an amount, compared with the usual agent cash-out. */
export async function cashOut(amountTaka: number) {
  const amount = toPaisa(amountTaka.toFixed(2));
  const options = cashOutOptions(amount, await feeTable());
  if (!options.length) throw new ApiError(404, "The fee table is empty — the admin needs to add MFS fees");
  const best = options[0];
  const worst = options.at(-1)!;
  return {
    amountText: formatBDT(amount),
    best: { ...best, methodLabel: METHOD_LABEL[best.method] ?? best.method, feeText: formatBDT(best.fee) },
    savingText: formatBDT(worst.fee - best.fee),
    text: `${best.provider} ${METHOD_IN_SENTENCE[best.method] ?? best.method}${best.pieces > 1 ? ` in ${best.pieces} withdrawals` : ""} costs ${formatBDT(best.fee)} — ${formatBDT(worst.fee - best.fee)} less than the most expensive way.`,
    options: options.map((o) => ({ provider: o.provider, method: o.method, methodLabel: METHOD_LABEL[o.method] ?? o.method, pieces: o.pieces, fee: toTaka(o.fee), feeText: formatBDT(o.fee), percent: Math.round((Number(o.fee) / Number(amount)) * 1000) / 10 })),
  };
}

// ── Admin: MFS fee table ──

export async function listFees() {
  const rows = await prisma.mfsFee.findMany({ orderBy: [{ provider: "asc" }, { sortOrder: "asc" }] });
  return rows.map((r) => ({ id: r.id, provider: r.provider, method: r.method, methodLabel: METHOD_LABEL[r.method], upTo: r.upTo === null ? null : toTaka(r.upTo), upToText: r.upTo === null ? "any" : formatBDT(r.upTo), ratePct: r.rateBps / 100, fixed: toTaka(r.fixed), fixedText: formatBDT(r.fixed), note: r.note }));
}

export async function createFee(input: { provider: string; method: string; upTo?: Paisa | null; ratePct: number; fixed: Paisa; note?: string }) {
  await prisma.mfsFee.create({ data: { provider: input.provider, method: input.method, upTo: input.upTo ?? null, rateBps: Math.round(input.ratePct * 100), fixed: input.fixed, note: input.note } });
  return listFees();
}

export async function updateFee(id: string, input: { provider?: string; method?: string; upTo?: Paisa | null; ratePct?: number; fixed?: Paisa; note?: string }) {
  if (!(await prisma.mfsFee.findUnique({ where: { id } }))) throw notFound("Fee");
  await prisma.mfsFee.update({ where: { id }, data: { provider: input.provider, method: input.method, upTo: input.upTo, rateBps: input.ratePct === undefined ? undefined : Math.round(input.ratePct * 100), fixed: input.fixed, note: input.note } });
  return listFees();
}

export async function deleteFee(id: string) {
  if (!(await prisma.mfsFee.findUnique({ where: { id } }))) throw notFound("Fee");
  await prisma.mfsFee.delete({ where: { id } });
  return listFees();
}
