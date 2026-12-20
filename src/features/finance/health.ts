import { budgetForMonth, monthKey, todayIso } from './ledger';
import { formatMoney, summarize, type ExpenseCategory, type FinancialProfile } from './profile';

/**
 * A 0–100 financial health score built from five factors, each explained in
 * plain language with the user's own numbers. It is a rule of thumb, not a
 * credit score, and says so wherever it is shown.
 */

export type HealthFactorId = 'savings-rate' | 'safety-net' | 'debt' | 'budget' | 'balance';

export type HealthFactor = {
  id: HealthFactorId;
  label: string;
  /** 0–100 for this factor. */
  score: number;
  /** Share of the total score (weights add up to 1). */
  weight: number;
  /** What the number is, using the user's figures. */
  detail: string;
  /** One concrete next step, when the factor isn't already strong. */
  tip: string | null;
};

export type HealthGrade = 'excellent' | 'good' | 'fair' | 'attention';

export type HealthScore = {
  score: number;
  grade: HealthGrade;
  label: string;
  summary: string;
  factors: HealthFactor[];
};

export const GRADE_LABELS: Record<HealthGrade, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  attention: 'Needs attention',
};

const WANTS: ExpenseCategory[] = ['shopping', 'entertainment', 'subscriptions', 'other'];
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const pct = (n: number) => `${Math.round(n * 100)}%`;

export function gradeFor(score: number): HealthGrade {
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'attention';
}

/** Null when there's no income yet: every factor is measured against it. */
export function healthScore(p: FinancialProfile, now = new Date()): HealthScore | null {
  const s = summarize(p);
  const income = s.monthlyIncome;
  if (income <= 0) return null;
  const money = (n: number) => formatMoney(n, p.currency);
  const factors: HealthFactor[] = [];

  // 1. Savings rate: 20% or more of income left over is full marks.
  const rate = s.leftOver / income;
  factors.push({
    id: 'savings-rate',
    label: 'Money left to save',
    weight: 0.25,
    score: Math.round(clamp((rate + 0.05) / 0.25) * 100),
    detail:
      rate >= 0
        ? `${money(s.leftOver)} a month (${pct(rate)} of income) is left after your costs.`
        : `Your costs are ${money(-s.leftOver)} a month more than your income.`,
    tip: rate >= 0.2 ? null : `Leaving 20% (${money(income * 0.2)}) a month is a strong target. Trimming flexible spending is the quickest way there.`,
  });

  // 2. Safety net: 3 months of costs scores 75, 6 months scores 100.
  const months = s.outgoing > 0 ? s.savings / s.outgoing : s.savings > 0 ? 6 : 0;
  factors.push({
    id: 'safety-net',
    label: 'Safety net',
    weight: 0.25,
    score: Math.round((clamp(months / 3) * 75 + clamp((months - 3) / 3) * 25)),
    detail:
      s.outgoing > 0
        ? `Your savings of ${money(s.savings)} cover ${months.toFixed(1)} months of costs.`
        : `You have ${money(s.savings)} saved.`,
    tip: months >= 3 ? null : `Three months of costs (${money(s.outgoing * 3)}) is a common safety net to aim for.`,
  });

  // 3. Debt: repayments under 10% of income score full; 50% or more scores zero.
  const dti = s.debtRepayment / income;
  factors.push({
    id: 'debt',
    label: 'Debt load',
    weight: 0.2,
    score: s.debt <= 0 && s.debtRepayment <= 0 ? 100 : Math.round(clamp(1 - (dti - 0.1) / 0.4) * 100),
    detail:
      s.debt <= 0 && s.debtRepayment <= 0
        ? 'You haven’t told us about any debt.'
        : `Repayments are ${money(s.debtRepayment)} a month, ${pct(dti)} of income${s.debt > 0 ? `, on ${money(s.debt)} owed` : ''}.`,
    tip: dti <= 0.2 ? null : 'Under 36% of income on repayments is generally manageable. Paying extra on the highest-interest debt first helps most.',
  });

  // 4. Budget: on pace for this month's budget, or a neutral score with no budget.
  const month = budgetForMonth(p, monthKey(todayIso()));
  let budgetScore = 50;
  let budgetDetail = 'You haven’t set a monthly budget yet.';
  let budgetTip: string | null = 'Setting a monthly budget lets Nemo warn you before you overspend.';
  if (month.budget > 0) {
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const elapsed = now.getDate() / daysInMonth;
    const used = month.spent / month.budget;
    budgetScore = used > 1 ? 15 : Math.round(clamp(1 - Math.max(0, used - elapsed) / 0.4) * 100);
    budgetDetail = `${pct(used)} of this month’s ${money(month.budget)} budget is used, with ${pct(elapsed)} of the month gone.`;
    budgetTip = used > elapsed + 0.1 ? `Spending is ahead of pace. ${money(Math.max(month.remaining, 0))} is left for the rest of the month.` : null;
  }
  factors.push({ id: 'budget', label: 'Budget control', weight: 0.15, score: budgetScore, detail: budgetDetail, tip: budgetTip });

  // 5. Balance: flexible spending ("wants") at or under 30% of income scores full.
  const wants = s.expensesByCategory.filter((c) => WANTS.includes(c.id)).reduce((t, c) => t + c.amount, 0);
  const wantsShare = wants / income;
  factors.push({
    id: 'balance',
    label: 'Spending balance',
    weight: 0.15,
    score: Math.round(clamp(1 - (wantsShare - 0.3) / 0.25) * 100),
    detail: `Shopping, fun, subscriptions and other extras are ${money(wants)} a month, ${pct(wantsShare)} of income.`,
    tip: wantsShare <= 0.3 ? null : `Bringing extras down to 30% of income (${money(income * 0.3)}) frees up ${money(wants - income * 0.3)} a month.`,
  });

  const score = Math.round(factors.reduce((t, f) => t + f.score * f.weight, 0));
  const grade = gradeFor(score);
  const weakest = [...factors].sort((a, b) => a.score - b.score)[0];
  const strongest = [...factors].sort((a, b) => b.score - a.score)[0];
  const summary =
    weakest.score >= 80
      ? `Every area looks healthy. Your strongest is ${strongest.label.toLowerCase()}.`
      : `Your strongest area is ${strongest.label.toLowerCase()}. The biggest gain would come from ${weakest.label.toLowerCase()}.`;
  return { score, grade, label: GRADE_LABELS[grade], summary, factors };
}
