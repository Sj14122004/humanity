import { categoryLabel } from '@/features/finance/transactions';

import { inMonth, ledger, monthKey, shiftMonth, sum, todayIso, totalsByCategory, type LedgerCategory } from './ledger';
import { summarize, type FinancialProfile, type TransactionCategory } from './profile';

/**
 * Month-by-month money in and out, from recorded data only: expenses you added
 * plus statement transactions. Nothing is filled in for months without records.
 */

export const RANGES = [
  { id: '3', label: '3 months' },
  { id: '6', label: '6 months' },
  { id: '12', label: '12 months' },
] as const;
export type RangeId = (typeof RANGES)[number]['id'];

export type MonthPoint = {
  key: string;
  /** Short month name, e.g. "Mar". */
  label: string;
  spent: number;
  earned: number;
  /** Any expense recorded in this month. */
  hasSpending: boolean;
  /** Any income recorded (from the statement) in this month. */
  hasEarning: boolean;
};

const shortMonth = (key: string) =>
  new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'short' });

export function trends(p: FinancialProfile, range: RangeId) {
  const months = Number(range);
  const thisMonth = monthKey(todayIso());
  const entries = ledger(p);
  const income = (p.statement?.transactions ?? []).filter((t) => t.type === 'income' && !t.excluded);

  const series: MonthPoint[] = Array.from({ length: months }, (_, i) => {
    const key = shiftMonth(thisMonth, i - months + 1);
    const out = inMonth(entries, key);
    const inn = income.filter((t) => monthKey(t.date) === key);
    return {
      key,
      label: shortMonth(key),
      spent: sum(out),
      earned: inn.reduce((t, x) => t + x.amount, 0),
      hasSpending: out.length > 0,
      hasEarning: inn.length > 0,
    };
  });

  const spendingMonths = series.filter((m) => m.hasSpending);
  const earningMonths = series.filter((m) => m.hasEarning);
  const totalSpent = spendingMonths.reduce((t, m) => t + m.spent, 0);
  const totalEarned = earningMonths.reduce((t, m) => t + m.earned, 0);

  // Net only counts months where both sides were recorded, so it isn't lopsided.
  const bothMonths = series.filter((m) => m.hasSpending && m.hasEarning);
  const net = bothMonths.reduce((t, m) => t + m.earned - m.spent, 0);

  const highest = spendingMonths.reduce<MonthPoint | null>((best, m) => (!best || m.spent > best.spent ? m : best), null);

  const periodEntries = entries.filter((e) => series.some((m) => m.key === monthKey(e.date)));
  const categories = totalsByCategory(periodEntries)
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((c) => ({ ...c, ...categoryLabel(c.id as TransactionCategory), id: c.id as LedgerCategory }));

  // This month so far: average per day elapsed.
  const today = new Date();
  const current = series[series.length - 1];
  const dailyThisMonth = current.hasSpending ? current.spent / today.getDate() : null;

  return {
    series,
    totalSpent,
    avgSpent: spendingMonths.length ? totalSpent / spendingMonths.length : 0,
    spendingMonths: spendingMonths.length,
    totalEarned,
    avgEarned: earningMonths.length ? totalEarned / earningMonths.length : 0,
    earningMonths: earningMonths.length,
    net,
    netMonths: bothMonths.length,
    highest,
    categories,
    dailyThisMonth,
    /** Expected monthly income from income streams or setup answers (an estimate). */
    expectedIncome: summarize(p).monthlyIncome,
    transactions: periodEntries.length,
  };
}

/** Compact money for axis labels: 1.2k, 15k, 1.1M. */
export function compactMoney(n: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(n);
  } catch {
    return n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n));
  }
}
