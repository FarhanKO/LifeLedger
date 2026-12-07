// Counsellor data access (System Plan §3): a counsellor sees a user's finances ONLY through an active,
// time-boxed ShareGrant, ONLY the sections the user ticked, read-only — and every view is logged.
// This lives in the engine layer because it reads several modules (tracker, budget, emergency fund,
// assessment, simulations) on the user's behalf.
import type { TokenUser } from "@/server/core/token";
import { formatBDT, toPaisa } from "@/server/core/money";
import { monthKey, today } from "@/server/core/time";
import * as budget from "@/server/modules/budget/service";
import * as consultations from "@/server/modules/consultations/service";
import * as emergency from "@/server/modules/emergency/service";
import * as onboarding from "@/server/modules/onboarding/service";
import * as shock from "@/server/modules/shock/service";
import * as tracker from "@/server/modules/tracker/service";

const tk = (n: number) => toPaisa(n.toFixed(2));

/** The read-only summary of only the shared sections; writes one access-log row per view. */
export async function sharedSummary(user: TokenUser, grantId: string) {
  const g = await consultations.grantForCounsellor(user, grantId);
  const has = (s: string) => g.sections.includes(s as (typeof g.sections)[number]);
  const month = monthKey(today());

  const cashflow = has("cashflow") ? await tracker.monthSummary(g.userId, month) : null;
  const plan = has("budget") ? await budget.getBudget(g.userId, month).catch(() => null) : null;
  const answers = has("debts") ? await onboarding.latestAnswers(g.userId) : null;
  const fund = has("emergencyFund") ? await emergency.overview(g.userId).catch(() => null) : null;
  const score = has("emergencyFund") ? await emergency.score(g.userId).catch(() => null) : null;
  const sims = has("simulations") ? await shock.list(g.userId) : null;

  await consultations.logAccess(g.id, g.counsellorId, g.sections);
  return {
    user: g.userName.split(" ")[0], // first name only
    expires: g.expires,
    readOnly: true,
    sections: g.sections,
    cashflow: cashflow && {
      month: cashflow.label, incomeText: cashflow.incomeText, spentText: cashflow.spentText, surplusText: cashflow.surplusText,
      buckets: cashflow.buckets.map((b) => ({ label: b.label, amountText: b.amountText, percent: b.percent })),
    },
    budget: plan && {
      month: plan.monthLabel, template: plan.template, plannedText: plan.plannedText, spentText: plan.spentText, overText: plan.overText, dailyAllowanceText: plan.dailyAllowanceText,
      groups: plan.groups.map((gr) => ({ name: gr.name, lines: gr.lines.map((l) => ({ name: l.name, plannedText: l.plannedText, spentText: l.spentText, state: l.state })) })),
    },
    debts: answers && answers.answers.debts.map((d) => ({ name: d.name, balanceText: formatBDT(tk(d.balance)), ratePct: d.ratePct, emiText: formatBDT(tk(d.emi)) })),
    emergencyFund: fund && {
      targetText: fund.targetText, savedText: fund.savedText, savedPercent: fund.savedPercent, gapText: fund.gapText, monthlyNeededText: fund.monthlyNeededText,
      score: score ? `${score.score} · ${score.band.name}` : null,
    },
    simulations: sims && sims.map((s) => ({ name: s.name, title: s.title, ...s.headline })),
  };
}
