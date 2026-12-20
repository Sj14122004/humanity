import {
  AGE_RANGES,
  CHALLENGES,
  EMPLOYMENT,
  EXPENSE_CATEGORIES,
  GOALS,
  HAS_OCCUPATION,
  INCOME_SOURCES,
  PAY_FREQUENCIES,
  SECTIONS,
  formatMoney,
  isSectionValid,
  type AgeRange,
  type Challenge,
  type Currency,
  type Employment,
  type ExpenseCategory,
  type FinancialProfile,
  type Goal,
  type IncomeSource,
  type PayFrequency,
  type SectionId,
} from '@/features/finance/profile';
import { findAmount } from '@/features/finance/quick-entry';

/**
 * Voice onboarding: Nemo asks the setup questions one at a time and reads the
 * answers from natural speech ("about fifty thousand a month", "main student
 * hoon", "no debt"). Every answer lands in the same profile fields as the
 * manual forms, so either mode can finish what the other started.
 */

export type Patch = Partial<FinancialProfile>;
/** What an answer meant: a change to the profile and a short recap, or not understood. */
export type Understood = { patch: Patch; recap: string } | null;

export type VoiceStep = {
  id: string;
  section: SectionId;
  ask: (p: FinancialProfile) => string;
  /** Examples shown under the question. */
  hint: string;
  /** Can be answered with "skip". */
  optional?: boolean;
  skipIf?: (p: FinancialProfile) => boolean;
  /** Tap-to-answer choices, for when speaking isn't convenient. */
  choices?: (p: FinancialProfile) => string[];
  understand: (answer: string, p: FinancialProfile) => Understood;
};

// ---- Understanding answers ---------------------------------------------------

const lower = (s: string) => s.toLowerCase().trim();
const NONE = /^(no|none|nothing|nil|zero|0|nahi|nahin|kuch nahi|koi nahi|nope|no debt|na)\b|^(नहीं|कुछ नहीं|कोई नहीं|शून्य)/;

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  a: 1, an: 1, half: 0.5,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, k: 1000, lakh: 100000, lac: 100000, lakhs: 100000, million: 1000000, crore: 10000000 };

/** "fifty thousand", "two lakh fifty thousand", "1.5 lakh", "₹40,000", "40k". */
export function spokenAmount(text: string): number | null {
  const t = lower(text).replace(/-/g, ' ');
  // Digits with a scale word: "1.5 lakh", "2 hazar".
  const digits = findAmount(t);
  // Words: "two lakh fifty thousand".
  let total = 0;
  let current = 0;
  let seen = false;
  for (const w of t.split(/[\s,]+/)) {
    if (w in UNITS) {
      current += UNITS[w];
      seen = seen || !['a', 'an'].includes(w);
    } else if (w in SCALES) {
      const scale = SCALES[w];
      if (scale === 100) current = (current || 1) * 100;
      else {
        total += (current || 1) * scale;
        current = 0;
      }
      seen = true;
    } else if (w === 'and') continue;
  }
  const words = seen ? total + current : 0;
  if (digits && digits.amount > 0) return digits.amount;
  if (words > 0) return words;
  return NONE.test(t) ? 0 : null;
}

/** Monthly unless the answer says yearly. */
const isYearly = (t: string) => /\b(year|yearly|annual|annually|per annum|p\.?a\.?|saal|salana|lpa)\b|साल|सालाना/.test(lower(t));

/** First option whose keywords appear in the answer. */
function matchOne<T extends string>(text: string, rules: [T, RegExp][]): T | null {
  const t = lower(text);
  return rules.find(([, re]) => re.test(t))?.[0] ?? null;
}
/** Every option whose keywords appear in the answer. */
function matchAll<T extends string>(text: string, rules: [T, RegExp][]): T[] {
  const t = lower(text);
  return rules.filter(([, re]) => re.test(t)).map(([id]) => id);
}

const EMPLOYMENT_RULES: [Employment, RegExp][] = [
  ['part-time', /part[ -]?time|पार्ट टाइम/],
  ['self-employed', /self[ -]?employed|own (a |my )?business|business|shop|dukaan|dukan|vyapar|व्यापार|दुकान|बिज़नेस/],
  ['freelancer', /freelanc|contract work|gig|फ्रीलांस/],
  ['student', /student|college|university|studying|padh|पढ़|छात्र|स्टूडेंट/],
  ['retired', /retired|pension|रिटायर/],
  ['unemployed', /unemployed|not working|no job|between jobs|looking for (a )?(job|work)|berozgar|naukri nahi|बेरोज़गार|नौकरी नहीं/],
  ['full-time', /full[ -]?time|employed|job|office|company|salaried|naukri|नौकरी|जॉब|working/],
];

const SOURCE_RULES: [IncomeSource, RegExp][] = [
  ['salary', /salary|salaried|wage|job|employer|naukri|tankhwah|सैलरी|तनख्वाह|नौकरी/],
  ['business', /business|shop|dukaan|vyapar|बिज़नेस|दुकान|व्यापार/],
  ['freelance', /freelanc|client|gig|consult/],
  ['investments', /invest|dividend|interest|stocks?|mutual fund|fd\b|ब्याज|निवेश/],
  ['rental', /rent(al)?( income)?|tenant|kiraya|किराया/],
  ['pension', /pension|पेंशन/],
  ['benefits', /benefit|government|stipend|scholarship|सरकारी|छात्रवृत्ति/],
  ['family', /family|parents|papa|mummy|husband|wife|spouse|ghar se|परिवार|माता|पिता/],
  ['other', /other|something else|aur kuch|अन्य/],
];

const FREQUENCY_RULES: [PayFrequency, RegExp][] = [
  ['biweekly', /every (two|2) weeks|fortnight|bi-?weekly|do hafte|दो हफ्ते/],
  ['twice-monthly', /twice a month|two times a month|15th|semi-?monthly|mahine mein do baar|महीने में दो बार/],
  ['weekly', /weekly|every week|each week|har hafte|हर हफ्ते|साप्ताहिक/],
  ['monthly', /monthly|every month|once a month|each month|per month|har mahine|mahina|हर महीने|मासिक|महीने/],
  ['irregular', /irregular|varies|it depends|not fixed|different|kabhi|fixed nahi|अलग अलग|तय नहीं/],
];

const GOAL_RULES: [Goal, RegExp][] = [
  ['build-savings', /sav(e|ing)|emergency|bachat|bachana|बचत|बचाना/],
  ['reduce-spending', /spend less|reduce (my )?spend|cut (back|spending)|unnecessary|kharcha kam|फ़िज़ूल|खर्च कम/],
  ['manage-expenses', /manage|track|control|budget|hisaab|हिसाब|बजट/],
  ['reduce-debt', /debt|loan|emi|credit card|karz|कर्ज|लोन/],
  ['major-purchase', /buy|purchase|house|home|car|bike|phone|wedding|shaadi|trip|travel|laptop|ghar|gaadi|खरीद|घर|गाड़ी|शादी/],
  ['wellness', /wellness|overall|better|healthy|future|stress|financial health|sab kuch|बेहतर/],
];

const CHALLENGE_RULES: [Challenge, RegExp][] = [
  ['saving', /(hard|difficult|can'?t|cannot|unable) to save|saving is hard|bachat nahi|bacha nahi pata|बचत नहीं|बचा नहीं/],
  ['overspending', /overspend|spend(ing)? (too much|more than)|impulse|zyada kharch|ज़्यादा खर्च/],
  ['allocating', /split|allocat|divide|where to put|paycheck|salary kaise|बाँट/],
  ['managing', /keep(ing)? track|manage|track|lose track|hisaab|हिसाब/],
  ['no-plan', /no plan|plan|direction|don'?t know where|koi plan nahi|प्लान/],
];

const CURRENCY_RULES: [Currency, RegExp][] = [
  ['INR', /rupee|rupaye|inr|₹|india|रुपये|रुपया/],
  ['USD', /dollar|usd|\$|us\b|america/],
  ['GBP', /pound|gbp|£|uk|britain/],
  ['EUR', /euro|eur|€/],
  ['CAD', /canad/],
  ['AUD', /austral/],
  ['JPY', /yen|jpy|japan/],
];

function ageFrom(text: string): AgeRange | null {
  const t = lower(text);
  const n = /(\d{2})/.exec(t)?.[1];
  const words: Record<string, number> = { teen: 19, twenties: 25, thirties: 35, forties: 45, fifties: 55, sixties: 62, seventies: 70 };
  const age = n ? Number(n) : Object.entries(words).find(([w]) => t.includes(w))?.[1] ?? spokenAmount(t);
  if (!age) return null;
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  if (age < 65) return '55-64';
  return '65+';
}

/** "My name is Asha", "I'm Ravi Kumar", "mera naam Priya hai" → the name. */
function nameFrom(text: string) {
  const cleaned = text
    .trim()
    .replace(/^(hi|hello|hey|namaste)[,!.\s]+/i, '')
    .replace(/^(my name is|my name's|i am|i'm|it's|this is|call me|mera naam|mai|main|मेरा नाम)\s+/i, '')
    .replace(/\s+(hai|hain|है)\.?$/i, '')
    .replace(/[.!?,]+$/g, '')
    .trim();
  const words = cleaned.split(/\s+/).slice(0, 4).join(' ');
  return words
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

const labelOf = <T extends string>(list: readonly { id: T; label: string }[], id: T) => list.find((x) => x.id === id)?.label ?? id;

// ---- The script ------------------------------------------------------------------

const money = (p: FinancialProfile, n: number) => formatMoney(n, p.currency);

function amountStep(
  id: string,
  section: SectionId,
  ask: string,
  field: 'savings' | 'debt' | 'debtRepayment' | 'commitments',
  recapLabel: string,
  extra: Partial<VoiceStep> = {},
): VoiceStep {
  return {
    id,
    section,
    ask: () => ask,
    hint: 'Say an amount, like “20,000” or “none”.',
    optional: true,
    choices: () => ['None'],
    understand: (a, p) => {
      const n = spokenAmount(a);
      if (n === null) return null;
      return { patch: { [field]: n > 0 ? String(Math.round(n)) : '' } as Patch, recap: `${recapLabel}: ${n > 0 ? money(p, n) : 'none'}` };
    },
    ...extra,
  };
}

function expenseStep(id: ExpenseCategory, ask: string): VoiceStep {
  const label = EXPENSE_CATEGORIES.find((c) => c.id === id)!.label;
  return {
    id: `expense-${id}`,
    section: 'expenses',
    ask: () => ask,
    hint: 'A rough monthly amount is fine. Say “none” or “skip” if it doesn’t apply.',
    optional: true,
    choices: () => ['None'],
    understand: (a, p) => {
      const n = spokenAmount(a);
      if (n === null) return null;
      const monthly = isYearly(a) ? n / 12 : n;
      return {
        patch: { expenses: { ...p.expenses, [id]: monthly > 0 ? String(Math.round(monthly)) : '' } },
        recap: `${label}: ${monthly > 0 ? `${money(p, monthly)} a month` : 'none'}`,
      };
    },
  };
}

export const VOICE_STEPS: VoiceStep[] = [
  // About you
  {
    id: 'name',
    section: 'about',
    ask: (p) => (p.name ? `Hi! I’m Nemo. Shall I call you ${p.name.split(' ')[0]}? Say yes, or tell me another name.` : 'Hi! I’m Nemo. What should I call you?'),
    hint: 'e.g. “Asha” or “Call me Ravi”.',
    choices: (p) => (p.name ? ['Yes'] : []),
    understand: (a, p) => {
      if (p.name && /^(yes|yeah|yep|sure|ok|okay|haan|ha|ji|हाँ|हां)\b/i.test(a.trim())) return { patch: {}, recap: `Name: ${p.name}` };
      const name = nameFrom(a);
      return name ? { patch: { name }, recap: `Name: ${name}` } : null;
    },
  },
  {
    id: 'age',
    section: 'about',
    ask: () => 'How old are you?',
    hint: 'Your age or a range, like “28” or “early thirties”.',
    choices: () => AGE_RANGES.map((a) => a.label),
    understand: (a) => {
      const byLabel = AGE_RANGES.find((r) => a.replace(/\s/g, '').includes(r.label.replace(/[–\s]/g, '-')) || a.includes(r.label));
      const age = byLabel?.id ?? ageFrom(a);
      return age ? { patch: { ageRange: age }, recap: `Age: ${labelOf(AGE_RANGES, age)}` } : null;
    },
  },
  {
    id: 'employment',
    section: 'about',
    ask: () => 'What’s your work situation? For example, a full-time job, your own business, studying, or retired.',
    hint: 'e.g. “I work full-time”, “freelancer”, “main student hoon”.',
    choices: () => EMPLOYMENT.map((e) => e.label),
    understand: (a) => {
      const byLabel = EMPLOYMENT.find((e) => lower(a) === lower(e.label))?.id;
      const e = byLabel ?? matchOne(a, EMPLOYMENT_RULES);
      return e ? { patch: { employment: e }, recap: `Work: ${labelOf(EMPLOYMENT, e)}` } : null;
    },
  },
  {
    id: 'occupation',
    section: 'about',
    ask: () => 'And what do you do?',
    hint: 'e.g. “software engineer”, “teacher”. Say “skip” to leave it out.',
    optional: true,
    skipIf: (p) => !p.employment || !HAS_OCCUPATION.includes(p.employment),
    understand: (a) => {
      const job = a.replace(/^(i am|i'm|i work as|as)\s+(an?\s+)?/i, '').replace(/[.!]+$/, '').trim();
      return job ? { patch: { occupation: job }, recap: `Occupation: ${job}` } : null;
    },
  },
  // Income
  {
    id: 'currency',
    section: 'income',
    ask: () => 'Which currency do you use? Rupees, dollars, pounds or euros?',
    hint: 'e.g. “rupees”.',
    choices: () => ['Rupees ₹', 'Dollars $', 'Pounds £', 'Euros €'],
    understand: (a) => {
      const c = matchOne(a, CURRENCY_RULES);
      return c ? { patch: { currency: c }, recap: `Currency: ${c}` } : null;
    },
  },
  {
    id: 'income',
    section: 'income',
    ask: () => 'How much money comes in, after tax? You can say it per month or per year.',
    hint: 'e.g. “50,000 a month” or “6 lakh a year”.',
    understand: (a, p) => {
      const n = spokenAmount(a);
      if (!n) return null;
      const yearly = isYearly(a);
      return {
        patch: { income: String(Math.round(n)), incomePeriod: yearly ? 'annual' : 'monthly' },
        recap: `Income: ${money(p, n)} ${yearly ? 'a year' : 'a month'}`,
      };
    },
  },
  {
    id: 'source',
    section: 'income',
    ask: () => 'Where does most of it come from? A salary, a business, freelance work, or something else?',
    hint: 'e.g. “salary”.',
    choices: () => INCOME_SOURCES.map((s) => s.label),
    understand: (a) => {
      const byLabel = INCOME_SOURCES.find((s) => lower(a) === lower(s.label))?.id;
      const s = byLabel ?? matchOne(a, SOURCE_RULES);
      return s ? { patch: { primarySource: s }, recap: `Main income: ${labelOf(INCOME_SOURCES, s)}` } : null;
    },
  },
  {
    id: 'more-sources',
    section: 'income',
    ask: () => 'Any other income, like rent, investments or side work? Say “no” if not.',
    hint: 'e.g. “some freelance and interest”, or “no”.',
    optional: true,
    choices: () => ['No'],
    understand: (a, p) => {
      if (NONE.test(lower(a))) return { patch: { additionalSources: [] }, recap: 'Other income: none' };
      const found = matchAll(a, SOURCE_RULES).filter((s) => s !== p.primarySource);
      return found.length
        ? { patch: { additionalSources: found }, recap: `Other income: ${found.map((s) => labelOf(INCOME_SOURCES, s)).join(', ')}` }
        : null;
    },
  },
  {
    id: 'frequency',
    section: 'income',
    ask: () => 'How often are you paid? Weekly, every two weeks, monthly, or does it vary?',
    hint: 'e.g. “monthly”.',
    choices: () => PAY_FREQUENCIES.map((f) => f.label),
    understand: (a) => {
      const byLabel = PAY_FREQUENCIES.find((f) => lower(a) === lower(f.label))?.id;
      const f = byLabel ?? matchOne(a, FREQUENCY_RULES);
      return f ? { patch: { payFrequency: f }, recap: `Paid: ${labelOf(PAY_FREQUENCIES, f).toLowerCase()}` } : null;
    },
  },
  // Expenses
  expenseStep('housing', 'Now your monthly costs. How much goes on rent or housing each month?'),
  expenseStep('groceries', 'Groceries?'),
  expenseStep('transport', 'Getting around: fuel, cabs, public transport?'),
  expenseStep('utilities', 'Bills, like electricity, phone and internet?'),
  expenseStep('shopping', 'Shopping, like clothes and things for home?'),
  expenseStep('entertainment', 'Eating out and entertainment?'),
  expenseStep('subscriptions', 'Subscriptions, like streaming or apps?'),
  expenseStep('healthcare', 'Healthcare and medicines?'),
  expenseStep('other', 'Anything else you pay regularly each month?'),
  // Savings & debt
  amountStep('savings', 'commitments', 'How much do you have in savings right now?', 'savings', 'Savings'),
  amountStep('debt', 'commitments', 'Do you owe anything, like loans or credit cards? How much in total?', 'debt', 'Debt'),
  amountStep('repayment', 'commitments', 'How much do you repay each month?', 'debtRepayment', 'Repayments', {
    skipIf: (p) => !Number(p.debt),
  }),
  amountStep('commitments', 'commitments', 'Any other fixed monthly commitments, like insurance or sending money to family?', 'commitments', 'Other commitments'),
  // Goals
  {
    id: 'goals',
    section: 'goals',
    ask: () => 'What would you like to achieve with your money? For example, build savings, cut spending, pay off debt, or save for something big.',
    hint: 'Say as many as you like.',
    choices: () => GOALS.map((g) => g.label),
    understand: (a) => {
      const byLabel = GOALS.filter((g) => lower(a).includes(lower(g.label))).map((g) => g.id);
      const goals = [...new Set([...byLabel, ...matchAll(a, GOAL_RULES)])];
      return goals.length ? { patch: { goals }, recap: `Goals: ${goals.map((g) => labelOf(GOALS, g)).join(', ')}` } : null;
    },
  },
  {
    id: 'purchase',
    section: 'goals',
    ask: () => 'What are you saving for, and roughly how much will it cost?',
    hint: 'e.g. “a car, about 5 lakh”.',
    optional: true,
    skipIf: (p) => !p.goals.includes('major-purchase'),
    understand: (a, p) => {
      const n = spokenAmount(a);
      const what = a
        .replace(/(about|around|roughly|approx\w*|lagbhag)?\s*[₹$€£]?\s*[\d,.]+\s*(k|lakh|lac|thousand|hazar|crore|million)?/gi, ' ')
        .replace(/\b(a|an|my|for|to buy|i want|saving for|costs?|it|will|be|is)\b/gi, ' ')
        .replace(/[,.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!n && !what) return null;
      return {
        patch: { purchaseWhat: what || p.purchaseWhat, purchaseTarget: n ? String(Math.round(n)) : p.purchaseTarget },
        recap: `Saving for: ${what || 'a big purchase'}${n ? `, ${money(p, n)}` : ''}`,
      };
    },
  },
  {
    id: 'challenges',
    section: 'goals',
    ask: () => 'Last one. What makes money hardest for you right now? For example saving, overspending, or not having a plan. Say “nothing” if all is fine.',
    hint: 'Optional.',
    optional: true,
    choices: () => [...CHALLENGES.map((c) => c.label), 'Nothing'],
    understand: (a) => {
      if (NONE.test(lower(a)) || /nothing|all good|fine/i.test(a)) return { patch: { challenges: [] }, recap: 'Challenges: none' };
      const byLabel = CHALLENGES.filter((c) => lower(a).includes(lower(c.label))).map((c) => c.id);
      const found = [...new Set([...byLabel, ...matchAll(a, CHALLENGE_RULES)])];
      return found.length ? { patch: { challenges: found }, recap: `Hardest: ${found.map((c) => labelOf(CHALLENGES, c)).join(', ')}` } : null;
    },
  },
];

/** Commands that work at any step. */
export const COMMANDS = {
  skip: /^(skip|pass|next|later|don'?t know|not sure|chhodo|aage|छोड़ो|आगे)\b/i,
  back: /^(back|go back|previous|undo|wapas|peeche|पीछे|वापस)\b/i,
  repeat: /^(repeat|say (that|it) again|what\??|sorry\??|pardon|phir se|dobara|फिर से|दोबारा)\b/i,
};

/** The next step to ask from `from` on, skipping ones that don't apply. */
export function nextStep(p: FinancialProfile, from: number) {
  for (let i = from; i < VOICE_STEPS.length; i++) {
    const s = VOICE_STEPS[i];
    if (!s.skipIf?.(p)) return i;
  }
  return VOICE_STEPS.length;
}

/** Mark each section done that now has all its required answers. */
export function finishSections(p: FinancialProfile): FinancialProfile {
  const done = SECTIONS.filter((s) => isSectionValid(p, s.id)).map((s) => s.id);
  return { ...p, completedSections: [...new Set([...p.completedSections, ...done])] };
}
