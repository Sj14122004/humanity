import {
  EXPENSE_CATEGORIES,
  INCOME_SOURCES,
  type ExpenseCategory,
  type FinancialProfile,
  type IncomeSource,
  type PayFrequency,
  type Transaction,
  type TransactionCategory,
} from './profile';

// ---- Categories ------------------------------------------------------------

export const EXPENSE_TRANSACTION_CATEGORIES = [
  ...EXPENSE_CATEGORIES,
  { id: 'debt', label: 'Debt repayment', emoji: '💳' },
  { id: 'transfer', label: 'Transfer / savings', emoji: '🔁' },
] as const;

export function categoryLabel(category: TransactionCategory) {
  const all = [...EXPENSE_TRANSACTION_CATEGORIES, ...INCOME_SOURCES] as readonly {
    id: string;
    label: string;
    emoji?: string;
  }[];
  return all.find((c) => c.id === category) ?? { id: category, label: category, emoji: '•' };
}

/**
 * Keyword rules, checked in order (first match wins), so more specific rules
 * (e.g. "uber eats") come before broader ones ("uber").
 */
const EXPENSE_RULES: [Exclude<TransactionCategory, IncomeSource>, RegExp][] = [
  ['transfer', /\b(transfer to|to savings|self transfer|own account|investment|mutual fund|\bsip\b|brokerage|zerodha|groww|vanguard|fidelity|robinhood)/i],
  ['debt', /\b(loan|emi|repayment|credit card (payment|bill)|card payment|cc payment|student loan|finance charge)/i],
  ['subscriptions', /\b(netflix|spotify|prime video|amazon prime|disney|hulu|hbo|youtube|apple\.com|icloud|google (one|storage)|adobe|chatgpt|openai|subscription|membership|patreon|audible)/i],
  ['entertainment', /\b(uber ?eats|doordash|deliveroo|grubhub|swiggy|zomato|restaurant|cafe|coffee|starbucks|mcdonald|kfc|domino|pizza|burger|bar\b|pub\b|cinema|movie|pvr|inox|theatre|concert|ticketmaster|bookmyshow|steam|playstation|xbox|nintendo)/i],
  ['housing', /\b(rent|mortgage|landlord|housing|property|lease|hoa|maintenance charge|society)/i],
  ['utilities', /\b(electric|electricity|power|water|gas bill|internet|broadband|wifi|fibre|fiber|phone bill|mobile|airtel|jio|vodafone|verizon|at&t|t-mobile|comcast|xfinity|utility|council tax|insurance)/i],
  ['groceries', /\b(grocery|groceries|supermarket|tesco|sainsbury|asda|aldi|lidl|kroger|safeway|whole foods|trader joe|costco|walmart|carrefour|dmart|bigbasket|blinkit|zepto|instamart|reliance fresh|market)/i],
  ['transport', /\b(uber|lyft|ola\b|rapido|taxi|cab\b|fuel|petrol|diesel|gas station|shell|chevron|exxon|\bbp\b|metro|transit|train|rail|bus\b|parking|toll|fastag|airline|flight)/i],
  ['healthcare', /\b(pharmacy|chemist|hospital|clinic|doctor|dental|dentist|medical|health|apollo|cvs|walgreens|boots|optician|lab)/i],
  ['shopping', /\b(amazon|flipkart|myntra|ajio|ebay|etsy|target|ikea|zara|h&m|uniqlo|nike|apple store|best buy|shop|store|mall|retail)/i],
];

const INCOME_RULES: [IncomeSource, RegExp][] = [
  ['salary', /\b(salary|payroll|wages|sal\b|pay ?roll|employer)/i],
  ['freelance', /\b(upwork|fiverr|freelance|invoice|consulting)/i],
  ['investments', /\b(dividend|interest|int\.? credit|capital gain)/i],
  ['rental', /\b(rent received|rental income|tenant)/i],
  ['pension', /\b(pension|annuity|social security)/i],
  ['benefits', /\b(benefit|universal credit|unemployment|stipend|govt|government|tax refund)/i],
];

export function categorize(description: string, type: Transaction['type']): TransactionCategory {
  if (type === 'income') {
    if (/\b(transfer from|self transfer|own account|from savings)/i.test(description)) return 'other';
    return INCOME_RULES.find(([, re]) => re.test(description))?.[0] ?? 'other';
  }
  return EXPENSE_RULES.find(([, re]) => re.test(description))?.[0] ?? 'other';
}

/** Words that suggest money coming in, used only when nothing else tells us. */
export const looksLikeIncome = (description: string) =>
  /\b(salary|payroll|deposit|refund|cashback|interest|dividend|received|credit\b|reversal|transfer from)/i.test(
    description,
  );

// ---- Summary ---------------------------------------------------------------

/**
 * How many months the statement covers (at least 1): the number of calendar
 * months its dates fall in, since statements usually cover whole months.
 */
export function monthsCovered(transactions: Transaction[]) {
  const months = new Set(
    transactions.map((t) => /^(\d{4}-\d{2})-\d{2}$/.exec(t.date)?.[1]).filter(Boolean),
  );
  return Math.max(1, months.size);
}

export function summarizeTransactions(transactions: Transaction[]) {
  const included = transactions.filter((t) => !t.excluded);
  const months = monthsCovered(included);
  const income = included.filter((t) => t.type === 'income');
  const expenses = included.filter((t) => t.type === 'expense' && t.category !== 'transfer');

  const totalIncome = income.reduce((s, t) => s + t.amount, 0);
  const totalExpenses = expenses.reduce((s, t) => s + t.amount, 0);

  const byCategory = new Map<string, number>();
  for (const t of expenses) byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
  const categories = [...byCategory.entries()]
    .map(([id, total]) => ({ ...categoryLabel(id as TransactionCategory), total, monthly: total / months }))
    .sort((a, b) => b.total - a.total);

  const incomeBySource = new Map<IncomeSource, number>();
  for (const t of income) {
    const src = t.category as IncomeSource;
    incomeBySource.set(src, (incomeBySource.get(src) ?? 0) + t.amount);
  }
  const topSource = [...incomeBySource.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    months,
    count: included.length,
    totalIncome,
    totalExpenses,
    monthlyIncome: totalIncome / months,
    monthlyExpenses: totalExpenses / months,
    monthlyNet: (totalIncome - totalExpenses) / months,
    categories,
    incomeSources: [...incomeBySource.keys()],
    topSource,
    payFrequency: guessPayFrequency(income.filter((t) => t.category === 'salary'), months),
  };
}

function guessPayFrequency(salary: Transaction[], months: number): PayFrequency | null {
  if (salary.length === 0) return null;
  const perMonth = salary.length / months;
  if (perMonth >= 3.5) return 'weekly';
  if (perMonth >= 1.8) return 'biweekly';
  if (perMonth >= 0.8) return 'monthly';
  return 'irregular';
}

const round = (n: number) => String(Math.round(n));

/**
 * Copies monthly figures from the statement into the profile answers:
 * income, its sources, each expense category and debt repayments.
 * Answers the statement can't tell us (age, goals, savings...) are untouched.
 */
export function applyStatementToProfile(p: FinancialProfile): FinancialProfile {
  if (!p.statement) return p;
  const s = summarizeTransactions(p.statement.transactions);
  const monthlyFor = (id: string) => s.categories.find((c) => c.id === id)?.monthly ?? 0;

  const expenses = { ...p.expenses };
  for (const c of EXPENSE_CATEGORIES) {
    const value = monthlyFor(c.id);
    expenses[c.id as ExpenseCategory] = value > 0 ? round(value) : '';
  }
  const primary = p.primarySource ?? s.topSource;

  return {
    ...p,
    income: s.monthlyIncome > 0 ? round(s.monthlyIncome) : p.income,
    incomePeriod: s.monthlyIncome > 0 ? 'monthly' : p.incomePeriod,
    primarySource: primary,
    additionalSources: [
      ...new Set([...p.additionalSources, ...s.incomeSources.filter((x) => x !== primary)]),
    ],
    payFrequency: p.payFrequency ?? s.payFrequency,
    expenses,
    debtRepayment: monthlyFor('debt') > 0 ? round(monthlyFor('debt')) : p.debtRepayment,
    statement: { ...p.statement, appliedAt: new Date().toISOString() },
  };
}
