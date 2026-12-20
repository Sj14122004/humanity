import {
  EXPENSE_CATEGORIES,
  parseAmount,
  type ExpenseCategory,
  type FinancialProfile,
} from './profile';

/**
 * One list of real spending: expenses logged by hand plus expenses read from
 * the bank statement (excluding transfers and anything the user left out).
 */
export type LedgerCategory = ExpenseCategory | 'debt';

export type LedgerEntry = {
  id: string;
  source: 'manual' | 'statement';
  /** YYYY-MM-DD when known. */
  date: string;
  amount: number;
  category: LedgerCategory;
  description: string;
};

export function ledger(p: FinancialProfile): LedgerEntry[] {
  const manual: LedgerEntry[] = p.expenseLog.map((e) => ({
    id: e.id,
    source: 'manual',
    date: e.date,
    amount: parseAmount(e.amount),
    category: e.category,
    description: e.description,
  }));
  const fromStatement: LedgerEntry[] = (p.statement?.transactions ?? [])
    .filter((t) => t.type === 'expense' && !t.excluded && t.category !== 'transfer')
    .map((t) => ({
      id: t.id,
      source: 'statement',
      date: t.date,
      amount: t.amount,
      category: (EXPENSE_CATEGORIES.some((c) => c.id === t.category) || t.category === 'debt'
        ? t.category
        : 'other') as LedgerCategory,
      description: t.description,
    }));
  return [...manual, ...fromStatement].sort((a, b) => b.date.localeCompare(a.date));
}

// ---- Dates & periods ---------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => toIsoDate(new Date());
export const monthKey = (iso: string) => iso.slice(0, 7); // YYYY-MM

export function fromIsoDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDay(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return fromIsoDate(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatMonth(key: string) {
  return fromIsoDate(`${key}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function shiftMonth(key: string, by: number) {
  const d = fromIsoDate(`${key}-01`);
  d.setMonth(d.getMonth() + by);
  return monthKey(toIsoDate(d));
}

export const PERIODS = [
  { id: 'this-month', label: 'This month' },
  { id: 'last-month', label: 'Last month' },
  { id: '3-months', label: '3 months' },
  { id: 'this-year', label: 'This year' },
  { id: 'all', label: 'All time' },
] as const;
export type Period = (typeof PERIODS)[number]['id'];

/** Inclusive start / exclusive end (YYYY-MM-DD), or null for all time. */
function periodRange(period: Period, now = new Date()): [string, string] | null {
  const thisMonth = monthKey(toIsoDate(now));
  switch (period) {
    case 'this-month':
      return [`${thisMonth}-01`, `${shiftMonth(thisMonth, 1)}-01`];
    case 'last-month':
      return [`${shiftMonth(thisMonth, -1)}-01`, `${thisMonth}-01`];
    case '3-months':
      return [`${shiftMonth(thisMonth, -2)}-01`, `${shiftMonth(thisMonth, 1)}-01`];
    case 'this-year':
      return [`${now.getFullYear()}-01-01`, `${now.getFullYear() + 1}-01-01`];
    case 'all':
      return null;
  }
}

export function inPeriod(entries: LedgerEntry[], period: Period) {
  const range = periodRange(period);
  if (!range) return entries;
  return entries.filter((e) => e.date >= range[0] && e.date < range[1]);
}

export const inMonth = (entries: LedgerEntry[], key: string) => entries.filter((e) => monthKey(e.date) === key);

export function totalsByCategory(entries: LedgerEntry[]) {
  const map = new Map<LedgerCategory, number>();
  for (const e of entries) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
  return [...map.entries()].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total);
}

export const sum = (entries: LedgerEntry[]) => entries.reduce((t, e) => t + e.amount, 0);

/** Months that have any spending, newest first, always including the current month. */
export function monthsWithData(entries: LedgerEntry[]) {
  const keys = new Set(entries.map((e) => monthKey(e.date)).filter((k) => /^\d{4}-\d{2}$/.test(k)));
  keys.add(monthKey(todayIso()));
  return [...keys].sort().reverse();
}

// ---- Budgets -----------------------------------------------------------------

export type BudgetLine = {
  id: LedgerCategory | 'total';
  budget: number;
  spent: number;
  remaining: number;
};

/** Spending against the overall and per-category budgets for one month. */
export function budgetForMonth(p: FinancialProfile, key: string) {
  const entries = inMonth(ledger(p), key);
  const spentBy = new Map(totalsByCategory(entries).map((c) => [c.id, c.total]));
  const categories: BudgetLine[] = EXPENSE_CATEGORIES.map((c) => {
    const budget = parseAmount(p.categoryBudgets[c.id] ?? '');
    const spent = spentBy.get(c.id) ?? 0;
    return { id: c.id, budget, spent, remaining: budget - spent };
  });
  const debt = spentBy.get('debt') ?? 0;
  const spent = sum(entries);
  const categoryTotal = categories.reduce((t, c) => t + c.budget, 0);
  const budget = parseAmount(p.monthlyBudget) || categoryTotal;
  return {
    entries,
    spent,
    debt,
    budget,
    /** The overall figure was set directly, not added up from categories. */
    budgetIsOverall: parseAmount(p.monthlyBudget) > 0,
    remaining: budget - spent,
    categories,
  };
}

// ---- Recurring payments -------------------------------------------------------

const NOISE = /\b(pos|card|purchase|payment|debit|dd|direct|so|standing|order|online|ref|txn|upi|ach|visa|mastercard|recurring)\b/g;

/** A short, stable name for a merchant from a transaction description. */
export function merchantName(description: string) {
  const words = description
    .toLowerCase()
    .replace(/\.(com|co|net|org|io)\b/g, ' ')
    .replace(/[^a-z&\s]/g, ' ')
    .replace(NOISE, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 2);
  const name = words.join(' ');
  return name ? name.replace(/\b\w/g, (c) => c.toUpperCase()) : description.slice(0, 20);
}

export type Recurring = { name: string; category: LedgerCategory; amount: number; months: number };

/**
 * Payments that repeat: the same merchant in two or more different months
 * with a similar amount, or anything categorised as a subscription.
 */
export function recurringPayments(entries: LedgerEntry[]): Recurring[] {
  const groups = new Map<string, LedgerEntry[]>();
  for (const e of entries) {
    const key = merchantName(e.description);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const out: Recurring[] = [];
  for (const [name, list] of groups) {
    const months = new Set(list.map((e) => monthKey(e.date))).size;
    const latest = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
    const similar = list.every((e) => Math.abs(e.amount - latest.amount) <= latest.amount * 0.15);
    const isSubscription = list.some((e) => e.category === 'subscriptions');
    if (isSubscription || (months >= 2 && similar)) {
      out.push({ name, category: isSubscription ? 'subscriptions' : latest.category, amount: latest.amount, months });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}
