import {
  EXPENSE_CATEGORIES,
  formatMoney,
  parseAmount,
  summarize,
  type ExpenseCategory,
  type FinancialProfile,
} from './profile';
import { budgetForMonth, inMonth, ledger, monthKey, recurringPayments, sum, todayIso } from './ledger';
import { summarizeTransactions } from './transactions';

/**
 * Category colours: fixed per category (never by rank), from the validated
 * categorical palette. "Other" is neutral grey. Low-contrast hues are always
 * shown next to a text label.
 */
export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  housing: '#257de0',
  groceries: '#f47230',
  transport: '#00b894',
  utilities: '#f2a600',
  shopping: '#ee7fac',
  entertainment: '#008a17',
  subscriptions: '#6a4ce2',
  healthcare: '#ec4647',
  other: '#9aa3ad',
};

export const STATUS = { good: '#0aac23', warning: '#fbb315', critical: '#dc3c3d' } as const;

/** Where a number comes from, shown as a badge next to it. */
export type Source = 'statement' | 'tracked' | 'reported' | 'estimate';

const NEEDS: ExpenseCategory[] = ['housing', 'groceries', 'transport', 'utilities', 'healthcare'];
const WANTS: ExpenseCategory[] = ['shopping', 'entertainment', 'subscriptions', 'other'];

/** Which profile figures still match what the statement says. */
export function statementSources(p: FinancialProfile) {
  if (!p.statement?.appliedAt) return { income: false, expenses: false };
  const s = summarizeTransactions(p.statement.transactions);
  const monthly = (id: string) => Math.round(s.categories.find((c) => c.id === id)?.monthly ?? 0);
  return {
    income: Number(p.income) === Math.round(s.monthlyIncome) && p.incomePeriod === 'monthly',
    expenses: EXPENSE_CATEGORIES.every((c) => Number(p.expenses[c.id] || 0) === monthly(c.id)),
  };
}

/** A 50/30/20-style monthly budget built from the profile (an estimate). */
export function budget(p: FinancialProfile) {
  const s = summarize(p);
  const sum = (ids: ExpenseCategory[]) =>
    s.expensesByCategory.filter((c) => ids.includes(c.id)).reduce((t, c) => t + c.amount, 0);
  const needs = sum(NEEDS) + s.debtRepayment + s.commitments;
  const wants = sum(WANTS);
  const save = Math.max(s.leftOver, 0);
  return [
    { id: 'needs', label: 'Needs', hint: 'Housing, food, bills, transport, debt', actual: needs, limit: s.monthlyIncome * 0.5, kind: 'max' },
    { id: 'wants', label: 'Wants', hint: 'Shopping, fun, subscriptions', actual: wants, limit: s.monthlyIncome * 0.3, kind: 'max' },
    { id: 'save', label: 'Saving', hint: 'What’s left to save or invest', actual: save, limit: s.monthlyIncome * 0.2, kind: 'min' },
  ] as const;
}

export type Insight = { id: string; tone: 'critical' | 'warning' | 'good' | 'tip'; title: string; body: string };

/**
 * Plain-language observations calculated from the profile and statement.
 * These are rules, not a language model; each one explains its own numbers.
 */
export function insights(p: FinancialProfile, limit = 4): Insight[] {
  const s = summarize(p);
  const money = (n: number) => formatMoney(n, p.currency);
  const out: Insight[] = [];
  const income = s.monthlyIncome;

  if (income > 0 && s.leftOver < 0) {
    out.push({
      id: 'overspend',
      tone: 'critical',
      title: 'You’re spending more than you earn',
      body: `About ${money(-s.leftOver)} more goes out than comes in each month. Start with your biggest flexible costs.`,
    });
  } else if (income > 0 && s.savingsRate >= 0.2) {
    out.push({
      id: 'saver',
      tone: 'good',
      title: `You can put away ${Math.round(s.savingsRate * 100)}% of your income`,
      body: `That’s ${money(s.leftOver)} a month, or ${money(s.leftOver * 12)} a year, if you save it.`,
    });
  } else if (income > 0 && s.savingsRate < 0.1) {
    out.push({
      id: 'tight',
      tone: 'warning',
      title: 'There’s little room to save',
      body: `Only ${money(Math.max(s.leftOver, 0))} is left each month. Even 5% of income (${money(income * 0.05)}) is a good start.`,
    });
  }

  if (s.outgoing > 0) {
    const months = s.savings / s.outgoing;
    if (months < 3) {
      out.push({
        id: 'emergency',
        tone: 'tip',
        title: 'Build a safety net',
        body: `Your savings cover ${months.toFixed(1)} months of costs. Three months (${money(s.outgoing * 3)}) is a common target.`,
      });
    } else if (months >= 6) {
      out.push({
        id: 'emergency-good',
        tone: 'good',
        title: 'Your safety net is solid',
        body: `Savings cover about ${Math.floor(months)} months of costs. Money beyond that could work harder elsewhere.`,
      });
    }
  }

  if (income > 0 && s.debtRepayment / income > 0.36) {
    out.push({
      id: 'debt-load',
      tone: 'warning',
      title: 'Debt takes a big share of your income',
      body: `${Math.round((s.debtRepayment / income) * 100)}% of income goes on repayments. Under 36% is generally considered manageable.`,
    });
  }
  if (s.debt > 0 && s.debtRepayment > 0) {
    const months = Math.ceil(s.debt / s.debtRepayment);
    out.push({
      id: 'debt-free',
      tone: 'tip',
      title: `Debt-free in about ${months < 24 ? `${months} months` : `${(months / 12).toFixed(1)} years`}`,
      body: `At ${money(s.debtRepayment)} a month, ignoring interest. Paying extra on the highest-interest debt first gets you there sooner.`,
    });
  }

  const housing = s.expensesByCategory.find((c) => c.id === 'housing')?.amount ?? 0;
  if (income > 0 && housing / income > 0.35) {
    out.push({
      id: 'housing',
      tone: 'warning',
      title: 'Housing costs are high for your income',
      body: `Housing is ${Math.round((housing / income) * 100)}% of income. Around 30% leaves more room for everything else.`,
    });
  }

  const flexible = s.expensesByCategory
    .filter((c) => WANTS.includes(c.id) && c.id !== 'other')
    .sort((a, b) => b.amount - a.amount)[0];
  if (flexible && income > 0 && flexible.amount / income > 0.08) {
    out.push({
      id: 'trim',
      tone: 'tip',
      title: `Trim ${flexible.label.toLowerCase()} by a fifth`,
      body: `Cutting ${money(flexible.amount * 0.2)} a month from ${flexible.label.toLowerCase()} adds up to ${money(flexible.amount * 0.2 * 12)} a year.`,
    });
  }

  // Budget for this month, from tracked spending.
  const month = budgetForMonth(p, monthKey(todayIso()));
  if (month.budget > 0) {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthShare = now.getDate() / daysInMonth;
    const used = month.spent / month.budget;
    if (used > 1) {
      out.push({
        id: 'budget-over',
        tone: 'critical',
        title: 'You’ve gone over this month’s budget',
        body: `You’ve spent ${money(month.spent)} of your ${money(month.budget)} budget.`,
      });
    } else if (used > monthShare + 0.15) {
      out.push({
        id: 'budget-pace',
        tone: 'warning',
        title: 'Spending is ahead of your budget',
        body: `${Math.round(used * 100)}% of the budget is used but only ${Math.round(monthShare * 100)}% of the month has passed. ${money(month.remaining)} left.`,
      });
    }
    const over = month.categories
      .filter((c) => c.budget > 0 && c.spent > c.budget)
      .sort((a, b) => b.spent - b.budget - (a.spent - a.budget))[0];
    if (over) {
      const label = EXPENSE_CATEGORIES.find((c) => c.id === over.id)!.label;
      out.push({
        id: 'category-over',
        tone: 'warning',
        title: `${label} is over budget`,
        body: `${money(over.spent)} spent against a ${money(over.budget)} budget this month.`,
      });
    }
  }

  // Savings goals with a deadline the current surplus can't meet.
  for (const g of p.savingsGoals) {
    const remaining = parseAmount(g.target) - parseAmount(g.saved);
    if (!g.targetDate || remaining <= 0) continue;
    const [y, m] = g.targetDate.split('-').map(Number);
    const now = new Date();
    const months = Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
    const needed = remaining / months;
    if (needed > Math.max(s.leftOver, 0)) {
      out.push({
        id: `goal-${g.id}`,
        tone: 'warning',
        title: `${g.name} needs ${money(needed)} a month`,
        body: `That’s more than the ${money(Math.max(s.leftOver, 0))} you have left over. Consider a later date or trimming spending.`,
      });
      break;
    }
  }

  const target = parseAmount(p.purchaseTarget);
  if (p.savingsGoals.length === 0 && p.goals.includes('major-purchase') && target > 0 && s.leftOver > 0) {
    const months = Math.max(0, Math.ceil((target - s.savings) / s.leftOver));
    out.push({
      id: 'purchase',
      tone: 'tip',
      title: months === 0 ? 'You could afford your goal today' : `${p.purchaseWhat || 'Your goal'} in about ${months} months`,
      body:
        months === 0
          ? `Your savings already cover the ${money(target)} target, though it would leave no safety net.`
          : `Saving all of your ${money(s.leftOver)} left over each month.`,
    });
  }

  // Tips aimed at what the user said is hardest (only with figures we have).
  const challenges = p.challenges ?? [];
  if (challenges.includes('allocating') && income > 0) {
    out.push({
      id: 'challenge-allocate',
      tone: 'tip',
      title: 'A simple way to split your pay',
      body: `Try about ${money(income * 0.5)} for needs, ${money(income * 0.3)} for wants and ${money(income * 0.2)} for savings each month (50 / 30 / 20).`,
    });
  }
  if (challenges.includes('overspending') && !parseAmount(p.monthlyBudget)) {
    out.push({
      id: 'challenge-overspend',
      tone: 'tip',
      title: 'Set a spending limit',
      body: 'You said you often spend more than planned. A monthly budget on the Money tab lets Nemo warn you at 80% and 100%.',
    });
  }
  if (challenges.includes('saving') && income > 0 && s.leftOver > 0 && p.savingsGoals.length === 0) {
    out.push({
      id: 'challenge-save',
      tone: 'tip',
      title: 'Give your savings a target',
      body: `You have about ${money(s.leftOver)} left each month. A savings goal makes it easier to put some aside first.`,
    });
  }

  out.push(...patterns(p));
  const rank = { critical: 0, warning: 1, tip: 2, good: 3 };
  const seen = new Set<string>();
  return out
    .filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
    .sort((a, b) => rank[a.tone] - rank[b.tone])
    .slice(0, limit);
}

/**
 * Patterns spotted in the user's own numbers: biggest cost, recurring
 * subscriptions, money left after tracked spending, flexible spending.
 * Every figure comes from the profile or tracked transactions.
 */
export function patterns(p: FinancialProfile): Insight[] {
  const s = summarize(p);
  const money = (n: number) => formatMoney(n, p.currency);
  const out: Insight[] = [];
  const entries = ledger(p);
  const thisMonth = inMonth(entries, monthKey(todayIso()));

  const largest = [...s.expensesByCategory].sort((a, b) => b.amount - a.amount)[0];
  if (largest && largest.amount > 0 && s.monthlyExpenses > 0) {
    out.push({
      id: 'largest',
      tone: 'tip',
      title: `Your largest monthly expense is ${largest.label.toLowerCase()}`,
      body: `${money(largest.amount)} a month, ${Math.round((largest.amount / s.monthlyExpenses) * 100)}% of your planned spending.`,
    });
  }

  const subs = recurringPayments(entries).filter((r) => r.category === 'subscriptions');
  if (subs.length >= 2) {
    const total = subs.reduce((t, r) => t + r.amount, 0);
    out.push({
      id: 'subscriptions',
      tone: 'tip',
      title: `You have ${subs.length} recurring subscriptions`,
      body: `${subs.map((r) => r.name).slice(0, 4).join(', ')}: about ${money(total)} a month, ${money(total * 12)} a year. Worth checking you use them all.`,
    });
  }

  if (s.monthlyIncome > 0 && thisMonth.length > 0) {
    const spent = sum(thisMonth);
    const left = s.monthlyIncome - spent;
    if (left > 0) {
      out.push({
        id: 'remaining',
        tone: 'good',
        title: `${money(left)} remains after your recorded expenses`,
        body: `You’ve recorded ${money(spent)} of spending this month against ${money(s.monthlyIncome)} income. Only tracked expenses are counted.`,
      });
    }
  }

  const discretionary = s.expensesByCategory
    .filter((c) => (['shopping', 'entertainment', 'subscriptions', 'other'] as string[]).includes(c.id))
    .reduce((t, c) => t + c.amount, 0);
  if (s.monthlyIncome > 0 && discretionary / s.monthlyIncome > 0.15) {
    out.push({
      id: 'discretionary',
      tone: 'tip',
      title: 'You could save more by reviewing flexible spending',
      body: `Shopping, entertainment, subscriptions and other extras come to ${money(discretionary)} a month. Trimming them by 15% frees up ${money(discretionary * 0.15)}.`,
    });
  }
  return out;
}
