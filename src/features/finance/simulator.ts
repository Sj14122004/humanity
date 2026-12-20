import { parseAmount, summarize, type ExpenseCategory, type FinancialProfile } from './profile';

/**
 * "What if" savings projections. Everything is an estimate: a fixed monthly
 * deposit, an optional cut to flexible spending, and a steady yearly return
 * compounded monthly. Real returns vary, and the UI says so.
 */

export const FLEXIBLE: ExpenseCategory[] = ['shopping', 'entertainment', 'subscriptions', 'other'];

export type SimulationInput = {
  /** Saved each month from income, before any spending cut. */
  monthly: number;
  /** Share of flexible spending cut, 0–1, added to the monthly deposit. */
  cut: number;
  /** Yearly return, e.g. 0.06 for 6%. */
  annualReturn: number;
  months: number;
};

export type SimulationPoint = { month: number; balance: number; deposited: number };

export type Simulation = {
  monthlyDeposit: number;
  /** What the spending cut adds each month. */
  fromCut: number;
  points: SimulationPoint[];
  end: number;
  deposited: number;
  growth: number;
  /** Months until savings cover 3 months of costs (0 = already), null = not within the horizon. */
  safetyNetMonth: number | null;
  /** Months until each unfinished goal is reached by putting everything towards it. */
  goals: { id: string; name: string; emoji: string; month: number | null }[];
};

export function flexibleSpending(p: FinancialProfile) {
  return summarize(p)
    .expensesByCategory.filter((c) => FLEXIBLE.includes(c.id))
    .reduce((t, c) => t + c.amount, 0);
}

/** A sensible starting point: what's left over each month, or nothing. */
export function defaultMonthly(p: FinancialProfile) {
  return Math.max(0, Math.round(summarize(p).leftOver));
}

export function simulate(p: FinancialProfile, input: SimulationInput): Simulation {
  const s = summarize(p);
  const fromCut = flexibleSpending(p) * input.cut;
  const monthlyDeposit = Math.max(0, input.monthly + fromCut);
  const rate = input.annualReturn / 12;
  const start = s.savings;
  const safetyTarget = s.outgoing * 3;

  const points: SimulationPoint[] = [{ month: 0, balance: start, deposited: start }];
  let balance = start;
  let deposited = start;
  let safetyNetMonth: number | null = s.outgoing > 0 && start >= safetyTarget ? 0 : null;
  for (let m = 1; m <= input.months; m++) {
    balance = balance * (1 + rate) + monthlyDeposit;
    deposited += monthlyDeposit;
    points.push({ month: m, balance, deposited });
    if (safetyNetMonth === null && s.outgoing > 0 && balance >= safetyTarget) safetyNetMonth = m;
  }

  // Goals: how long the new deposit alone takes to fill each one (savings rate applies too).
  const goals = p.savingsGoals
    .filter((g) => parseAmount(g.saved) < parseAmount(g.target))
    .map((g) => {
      const remaining = parseAmount(g.target) - parseAmount(g.saved);
      let month: number | null = null;
      let pot = 0;
      for (let m = 1; m <= 600 && monthlyDeposit > 0; m++) {
        pot = pot * (1 + rate) + monthlyDeposit;
        if (pot >= remaining) {
          month = m;
          break;
        }
      }
      return { id: g.id, name: g.name, emoji: g.emoji, month };
    });

  return { monthlyDeposit, fromCut, points, end: balance, deposited, growth: balance - deposited, safetyNetMonth, goals };
}

export const formatDuration = (months: number) => {
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y} year${y === 1 ? '' : 's'}${m ? ` ${m} month${m === 1 ? '' : 's'}` : ''}`;
};
