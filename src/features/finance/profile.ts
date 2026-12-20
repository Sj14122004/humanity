/**
 * The user's financial profile, collected during setup.
 * Amounts are kept as the strings the user typed; use `summarize` for numbers.
 */

export type Option<T extends string> = { id: T; label: string; emoji?: string };

export const CURRENCIES = [
  { id: 'USD', label: 'USD $' },
  { id: 'EUR', label: 'EUR €' },
  { id: 'GBP', label: 'GBP £' },
  { id: 'INR', label: 'INR ₹' },
  { id: 'CAD', label: 'CAD $' },
  { id: 'AUD', label: 'AUD $' },
  { id: 'JPY', label: 'JPY ¥' },
] as const satisfies readonly Option<string>[];
export type Currency = (typeof CURRENCIES)[number]['id'];

export const AGE_RANGES = [
  { id: '18-24', label: '18–24' },
  { id: '25-34', label: '25–34' },
  { id: '35-44', label: '35–44' },
  { id: '45-54', label: '45–54' },
  { id: '55-64', label: '55–64' },
  { id: '65+', label: '65+' },
] as const satisfies readonly Option<string>[];
export type AgeRange = (typeof AGE_RANGES)[number]['id'];

export const EMPLOYMENT = [
  { id: 'full-time', label: 'Employed full-time', emoji: '💼' },
  { id: 'part-time', label: 'Employed part-time', emoji: '🕒' },
  { id: 'self-employed', label: 'Self-employed', emoji: '🏪' },
  { id: 'freelancer', label: 'Freelancer', emoji: '💻' },
  { id: 'student', label: 'Student', emoji: '🎓' },
  { id: 'unemployed', label: 'Not working right now', emoji: '🔎' },
  { id: 'retired', label: 'Retired', emoji: '🌴' },
] as const satisfies readonly Option<string>[];
export type Employment = (typeof EMPLOYMENT)[number]['id'];

/** Employment statuses where asking for an occupation makes sense. */
export const HAS_OCCUPATION: readonly Employment[] = ['full-time', 'part-time', 'self-employed', 'freelancer'];

export const INCOME_SOURCES = [
  { id: 'salary', label: 'Salary', emoji: '💼' },
  { id: 'business', label: 'Business', emoji: '🏪' },
  { id: 'freelance', label: 'Freelance', emoji: '💻' },
  { id: 'investments', label: 'Investments', emoji: '📈' },
  { id: 'rental', label: 'Rental income', emoji: '🏠' },
  { id: 'pension', label: 'Pension', emoji: '🌴' },
  { id: 'benefits', label: 'Benefits', emoji: '🤝' },
  { id: 'family', label: 'Family support', emoji: '👪' },
  { id: 'other', label: 'Other', emoji: '➕' },
] as const satisfies readonly Option<string>[];
export type IncomeSource = (typeof INCOME_SOURCES)[number]['id'];

export const PAY_FREQUENCIES = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Every 2 weeks' },
  { id: 'twice-monthly', label: 'Twice a month' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'irregular', label: 'Irregular' },
] as const satisfies readonly Option<string>[];
export type PayFrequency = (typeof PAY_FREQUENCIES)[number]['id'];

export const EXPENSE_CATEGORIES = [
  { id: 'housing', label: 'Rent or housing', emoji: '🏠' },
  { id: 'groceries', label: 'Groceries', emoji: '🛒' },
  { id: 'transport', label: 'Transportation', emoji: '🚗' },
  { id: 'utilities', label: 'Utilities & bills', emoji: '💡' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️' },
  { id: 'entertainment', label: 'Entertainment & eating out', emoji: '🎬' },
  { id: 'subscriptions', label: 'Subscriptions', emoji: '📺' },
  { id: 'healthcare', label: 'Healthcare', emoji: '🩺' },
  { id: 'other', label: 'Other regular expenses', emoji: '📦' },
] as const satisfies readonly Option<string>[];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]['id'];

export const GOALS = [
  { id: 'build-savings', label: 'Build savings', emoji: '🐷' },
  { id: 'reduce-spending', label: 'Reduce unnecessary spending', emoji: '✂️' },
  { id: 'manage-expenses', label: 'Manage monthly expenses', emoji: '📊' },
  { id: 'reduce-debt', label: 'Reduce debt', emoji: '💳' },
  { id: 'major-purchase', label: 'Save for a major purchase', emoji: '🏡' },
  { id: 'wellness', label: 'Improve overall financial wellness', emoji: '🌱' },
] as const satisfies readonly Option<string>[];
export type Goal = (typeof GOALS)[number]['id'];

export const CHALLENGES = [
  { id: 'saving', label: 'Finding it hard to save', emoji: '🪙' },
  { id: 'overspending', label: 'Spending more than I plan', emoji: '🛍️' },
  { id: 'allocating', label: 'Not sure how to split my paycheck', emoji: '🧩' },
  { id: 'managing', label: 'Keeping on top of expenses', emoji: '🗂️' },
  { id: 'no-plan', label: 'No clear financial plan', emoji: '🧭' },
] as const satisfies readonly Option<string>[];
export type Challenge = (typeof CHALLENGES)[number]['id'];

export type IncomePeriod = 'monthly' | 'annual';

/** The language Nemo answers in. "auto" follows the language of each question. */
export const NEMO_LANGUAGES = [
  { id: 'auto', label: 'Match my message' },
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'hinglish', label: 'Hinglish' },
] as const satisfies readonly Option<string>[];
export type NemoLanguage = (typeof NEMO_LANGUAGES)[number]['id'];

/** How often an income stream pays out. The amount is per payment. */
export const INCOME_FREQUENCIES = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Every 2 weeks' },
  { id: 'twice-monthly', label: 'Twice a month' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'irregular', label: 'Irregular (monthly average)' },
] as const satisfies readonly Option<string>[];
export type IncomeFrequency = (typeof INCOME_FREQUENCIES)[number]['id'];

const PAYMENTS_PER_MONTH: Record<IncomeFrequency, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  'twice-monthly': 2,
  monthly: 1,
  yearly: 1 / 12,
  irregular: 1,
};

/** An income the user manages: e.g. "Salary, 2,000 every 2 weeks". */
export type IncomeStream = {
  id: string;
  name: string;
  amount: string;
  source: IncomeSource;
  frequency: IncomeFrequency;
};

export const monthlyAmount = (stream: Pick<IncomeStream, 'amount' | 'frequency'>) =>
  parseAmount(stream.amount) * PAYMENTS_PER_MONTH[stream.frequency];

/** An expense the user logged by hand. */
export type ExpenseEntry = {
  id: string;
  amount: string;
  category: ExpenseCategory;
  /** YYYY-MM-DD */
  date: string;
  description: string;
};

export type SavingsGoal = {
  id: string;
  name: string;
  emoji: string;
  target: string;
  saved: string;
  /** Optional YYYY-MM-DD to reach the target by. */
  targetDate: string | null;
};

/** Which reminders the user wants, and when. */
export type NotificationPrefs = {
  /** Master switch; turning it on asks the phone for permission. */
  enabled: boolean;
  /** 1st of each month: review this month's budget. */
  budget: boolean;
  /** Weekly check-in on savings goals. */
  goals: boolean;
  /** Alert when spending reaches 80% / 100% of a budget. */
  spending: boolean;
  /** Monthly summary at the end of each month. */
  summary: boolean;
  /** Hour of day (0–23) for scheduled reminders. */
  hour: number;
  /** Spending alerts already sent, e.g. "2026-12:groceries:100", so each is sent once. */
  alerted: string[];
  /** Notifications shown in the app's Alerts tab, newest first. */
  inbox: InboxItem[];
};

export type InboxItem = {
  id: string;
  title: string;
  body: string;
  /** Screen to open, e.g. "/money?tab=budget". */
  url: string | null;
  at: string;
  read: boolean;
};

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  enabled: false,
  budget: true,
  goals: true,
  spending: true,
  summary: true,
  hour: 9,
  alerted: [],
  inbox: [],
};

/** The setup sections, in the order they are suggested. */
export const SECTIONS = [
  { id: 'about', title: 'About you', subtitle: 'Name, age and work', emoji: '👋' },
  { id: 'income', title: 'Income', subtitle: 'What comes in and how often', emoji: '💰' },
  { id: 'expenses', title: 'Monthly expenses', subtitle: 'Where your money goes', emoji: '🧾' },
  { id: 'commitments', title: 'Savings & debt', subtitle: 'What you have and what you owe', emoji: '🏦' },
  { id: 'goals', title: 'Goals', subtitle: 'What you want to achieve', emoji: '🎯' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

export const isSectionId = (value: unknown): value is SectionId =>
  SECTIONS.some((s) => s.id === value);

/** A transaction read from a bank statement (and possibly corrected by the user). */
export type Transaction = {
  id: string;
  /** ISO date (YYYY-MM-DD) when it could be read, otherwise the text as printed. */
  date: string;
  description: string;
  /** Always positive; `type` says which way the money moved. */
  amount: number;
  type: 'income' | 'expense';
  category: TransactionCategory;
  /** Left out of the summary (e.g. a transfer between own accounts). */
  excluded: boolean;
};

export type TransactionCategory = ExpenseCategory | 'debt' | 'transfer' | IncomeSource;

export type StatementData = {
  fileName: string;
  pageCount: number;
  uploadedAt: string;
  transactions: Transaction[];
  /** When the statement figures were copied into the profile answers. */
  appliedAt: string | null;
};

export type FinancialProfile = {
  name: string;
  ageRange: AgeRange | null;
  employment: Employment | null;
  occupation: string;

  currency: Currency;
  income: string;
  incomePeriod: IncomePeriod;
  primarySource: IncomeSource | null;
  additionalSources: IncomeSource[];
  payFrequency: PayFrequency | null;

  expenses: Record<ExpenseCategory, string>;

  savings: string;
  debt: string;
  debtRepayment: string;
  commitments: string;
  commitmentsNote: string;

  goals: Goal[];
  /** What makes money hard right now (optional). */
  challenges: Challenge[];
  purchaseWhat: string;
  purchaseTarget: string;

  statement: StatementData | null;

  // ---- Managed after setup (Money tab) ----
  /** Income streams. Once there is at least one, they replace the setup income answer. */
  incomes: IncomeStream[];
  /** Expenses logged by hand. */
  expenseLog: ExpenseEntry[];
  /** Overall monthly spending budget (blank = not set). */
  monthlyBudget: string;
  /** Per-category monthly budgets (blank = not set). */
  categoryBudgets: Record<ExpenseCategory, string>;
  savingsGoals: SavingsGoal[];
  /** True once setup answers have been turned into income streams and goals. */
  managedSeeded: boolean;
  /** True once Nemo's first-time welcome has been shown on the dashboard. */
  nemoWelcomed: boolean;
  notifications: NotificationPrefs;
  /** Profile photo as a small JPEG data URI, or null. */
  photo: string | null;
  /** Language Nemo replies in. */
  language: NemoLanguage;

  /** Sections the user has saved with all required answers. */
  completedSections: SectionId[];
  /** ISO time setup was finished; null while still in progress. */
  completedAt: string | null;
};

export function emptyProfile(name = ''): FinancialProfile {
  return {
    name,
    ageRange: null,
    employment: null,
    occupation: '',
    currency: 'USD',
    income: '',
    incomePeriod: 'monthly',
    primarySource: null,
    additionalSources: [],
    payFrequency: null,
    expenses: {
      housing: '',
      groceries: '',
      transport: '',
      utilities: '',
      shopping: '',
      entertainment: '',
      subscriptions: '',
      healthcare: '',
      other: '',
    },
    savings: '',
    debt: '',
    debtRepayment: '',
    commitments: '',
    commitmentsNote: '',
    goals: [],
    challenges: [],
    purchaseWhat: '',
    purchaseTarget: '',
    statement: null,
    completedSections: [],
    completedAt: null,
    incomes: [],
    expenseLog: [],
    monthlyBudget: '',
    categoryBudgets: {
      housing: '',
      groceries: '',
      transport: '',
      utilities: '',
      shopping: '',
      entertainment: '',
      subscriptions: '',
      healthcare: '',
      other: '',
    },
    savingsGoals: [],
    managedSeeded: false,
    nemoWelcomed: false,
    notifications: DEFAULT_NOTIFICATIONS,
    photo: null,
    language: 'auto',
  };
}

/** Parses a typed amount like "1,250.50" into a number (0 if empty or invalid). */
export function parseAmount(value: string): number {
  const n = Number(value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Cleans what the user types into a money field: digits and one decimal point. */
export function cleanAmountInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
}

export function formatMoney(value: number, currency: Currency): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value).toLocaleString()}`;
  }
}

export function summarize(p: FinancialProfile) {
  const income = parseAmount(p.income);
  const monthlyIncome =
    p.incomes.length > 0
      ? p.incomes.reduce((sum, stream) => sum + monthlyAmount(stream), 0)
      : p.incomePeriod === 'annual'
        ? income / 12
        : income;
  const expensesByCategory = EXPENSE_CATEGORIES.map((c) => ({
    ...c,
    amount: parseAmount(p.expenses[c.id]),
  }));
  const monthlyExpenses = expensesByCategory.reduce((sum, c) => sum + c.amount, 0);
  const debtRepayment = parseAmount(p.debtRepayment);
  const commitments = parseAmount(p.commitments);
  const outgoing = monthlyExpenses + debtRepayment + commitments;
  const leftOver = monthlyIncome - outgoing;
  return {
    monthlyIncome,
    monthlyExpenses,
    expensesByCategory,
    debtRepayment,
    commitments,
    outgoing,
    leftOver,
    savingsRate: monthlyIncome > 0 ? leftOver / monthlyIncome : 0,
    savings: parseAmount(p.savings),
    debt: parseAmount(p.debt),
  };
}

/** Whether a section has all its required answers. */
export function isSectionValid(p: FinancialProfile, id: SectionId): boolean {
  switch (id) {
    case 'about':
      return p.name.trim().length > 0 && !!p.ageRange && !!p.employment;
    case 'income':
      return p.income.trim().length > 0 && !!p.primarySource && !!p.payFrequency;
    case 'expenses':
    case 'commitments':
      return true; // every field is optional; blank means zero
    case 'goals':
      return p.goals.length > 0;
  }
}

export const isSectionComplete = (p: FinancialProfile, id: SectionId) =>
  p.completedSections.includes(id) && isSectionValid(p, id);

export const allSectionsComplete = (p: FinancialProfile) =>
  SECTIONS.every((s) => isSectionComplete(p, s.id));

/** The first section still to do, if any. */
export const nextIncompleteSection = (p: FinancialProfile): SectionId | null =>
  SECTIONS.find((s) => !isSectionComplete(p, s.id))?.id ?? null;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * After setup, turn the answers into things the user manages directly:
 * the main income becomes an income stream, and goals become savings goals.
 * Runs once per profile.
 */
export function seedManagedData(p: FinancialProfile): FinancialProfile {
  if (p.managedSeeded || !p.completedAt) return p;
  const incomes = [...p.incomes];
  const monthly = p.incomePeriod === 'annual' ? parseAmount(p.income) / 12 : parseAmount(p.income);
  if (incomes.length === 0 && monthly > 0 && p.primarySource) {
    const frequency: IncomeFrequency = p.payFrequency ?? 'monthly';
    incomes.push({
      id: newId(),
      name: INCOME_SOURCES.find((s) => s.id === p.primarySource)?.label ?? 'Income',
      amount: String(Math.round(monthly / PAYMENTS_PER_MONTH[frequency])),
      source: p.primarySource,
      frequency,
    });
  }
  const goals = [...p.savingsGoals];
  if (goals.length === 0) {
    const s = summarize({ ...p, incomes });
    if (s.outgoing > 0) {
      const target = Math.round(s.outgoing * 3);
      goals.push({
        id: newId(),
        name: 'Safety net',
        emoji: '🛟',
        target: String(target),
        saved: String(Math.min(Math.round(s.savings), target)),
        targetDate: null,
      });
    }
    if (p.goals.includes('major-purchase') && parseAmount(p.purchaseTarget) > 0) {
      goals.push({
        id: newId(),
        name: p.purchaseWhat || 'Major purchase',
        emoji: '🏡',
        target: p.purchaseTarget,
        saved: '0',
        targetDate: null,
      });
    }
  }
  return { ...p, incomes, savingsGoals: goals, managedSeeded: true };
}
