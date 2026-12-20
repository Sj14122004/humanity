import type { Href } from 'expo-router';

import type { NemoMood } from '@/components/nemo/nemo';
import { healthScore } from '@/features/finance/health';
import { insights } from '@/features/finance/insights';
import {
  budgetForMonth,
  formatDay,
  inMonth,
  ledger,
  monthKey,
  recurringPayments,
  shiftMonth,
  sum,
  todayIso,
  totalsByCategory,
  type LedgerCategory,
  type LedgerEntry,
} from '@/features/finance/ledger';
import {
  INCOME_FREQUENCIES,
  formatMoney,
  monthlyAmount,
  parseAmount,
  summarize,
  type FinancialProfile,
} from '@/features/finance/profile';
import { findAmount as findAmountIn, parseExpenseText } from '@/features/finance/quick-entry';
import { SETUP_HUB } from '@/features/finance/routes';
import { formatDuration, simulate } from '@/features/finance/simulator';
import { categoryLabel } from '@/features/finance/transactions';

import { LOCAL_HANDLERS, TOPIC_NAMES_I18N, cat, smallTalk, type LocalReply } from './brain-i18n';
import { replyLang, type Lang } from './language';
import { safetyCheck } from './safety';

/**
 * Nemo's conversation engine.
 *
 * It works out what a question is about, keeps context between messages
 * (follow-ups like "what about transport?" or "and last month?"), asks for
 * missing details, and answers ONLY with figures from the user's profile and
 * tracked transactions. When a figure isn't known, it says so.
 *
 * This runs on the device. `askNemo` in ./ask.ts is the single entry point, so
 * a language model can later sit behind the same interface.
 */

export type Intent =
  | 'left'
  | 'top-spending'
  | 'save-paycheck'
  | 'afford'
  | 'subscriptions'
  | 'reduce'
  | 'commitments'
  | 'overspending'
  | 'income'
  | 'savings'
  | 'goals'
  | 'debt'
  | 'category'
  | 'overview'
  | 'patterns'
  | 'health'
  | 'simulate'
  | 'log-expense'
  | 'safety'
  | 'help'
  | 'greeting'
  | 'thanks'
  | 'memory'
  | 'unknown';

export type PeriodRef = 'this' | 'last';

/** What Nemo remembers within one conversation. */
export type ConversationState = {
  lastIntent?: Intent;
  lastCategory?: LedgerCategory;
  lastPeriod?: PeriodRef;
  /** Nemo asked a question and is waiting for this detail. */
  pending?: { intent: Intent; need: 'amount' };
  /** Nemo offered a next step; "yes" runs it. */
  offer?: { intent: Intent; category?: LedgerCategory };
  /** Figures the user told Nemo in this chat (not saved to the profile). */
  told?: { income?: number; paycheck?: number; subscriptions?: number };
  /** Language of the last reply, so "haan" / "ok" keep it. */
  lang?: Lang;
};

export type NemoAction = { label: string; href: Href };

export type NemoReply = {
  text: string;
  mood: NemoMood;
  suggestions: string[];
  actions: NemoAction[];
  intent: Intent;
  state: ConversationState;
};

/** A past conversation, for remembering what was discussed before. */
export type PastConversation = { title: string; topics: Intent[]; updatedAt: string };

// ---- Understanding -----------------------------------------------------------

const CATEGORY_WORDS: [LedgerCategory, RegExp][] = [
  ['subscriptions', /subscri|netflix|spotify|streaming|membership|सब्सक्रिप्शन/],
  ['housing', /\b(rent|mortgage|housing|home|landlord|kiraya|kiraaya|ghar)\b|किराया|घर/],
  ['groceries', /grocer|supermarket|food shop|\bfood\b|\b(ration|kirana|sabzi|sabji)\b|राशन|किराना|सब्ज़ी|सब्जी/],
  ['transport', /transport|travel|uber|taxi|\bcab|fuel|petrol|\bgas\b|\bcar\b|commut|\bbus\b|train|metro|\bauto\b|पेट्रोल|सफ़र|यात्रा/],
  ['utilities', /utilit|\bbills?\b|electric|water|internet|broadband|phone|\b(bijli|recharge)\b|बिजली|बिल/],
  ['shopping', /shopping|clothes|amazon|\bshop\b|\bkapde\b|शॉपिंग|कपड़े/],
  ['entertainment', /entertainment|eating out|restaurant|takeaway|take-away|going out|\bfun\b|dining|coffee|bahar khana|मनोरंजन|बाहर खाना/],
  ['healthcare', /\bhealth(?! score)(?!y)|medical|doctor|pharmac|dentist|\bdawai\b|दवाई|डॉक्टर/],
  ['debt', /\b(debt|loan|credit card|repayment|emi|karz|karza)|कर्ज|क़र्ज़|लोन/],
];

const INTENT_RULES: [Intent, RegExp][] = [
  ['thanks', /^(thanks|thank you|thx|cheers|great|perfect|awesome|nice)\b/],
  ['greeting', /^(hi|hey|hello|yo|good (morning|afternoon|evening))\b/],
  ['memory', /(last time|before|earlier|previous(ly)?|remember).*(talk|discuss|chat|ask)|what did (we|i) (talk|ask)/],
  ['help', /what can you do|\bhelp\b|how do(es)? (this|you) work/],
  ['health', /health score|financial health|financial wellness|\bmy score\b|how healthy|rate my finances/],
  ['simulate', /what if|if i (save|saved|put|keep|kept|invest)|simulat|projection|how much (will|would) i have/],
  ['overspending', /(spend|spending|spent).*more than.*(earn|make|income)|over ?spend|beyond my means|in the red/],
  ['afford', /afford|can i (spend|buy|get|go)|is it ok(ay)? to (spend|buy)|spend more/],
  ['save-paycheck', /(save|saving).*(pay ?check|pay ?cheque|salary|wage|each pay|per pay)|how much should i (save|put away)/],
  ['left', /\b(left|remaining|leftover|remain)\b|how much (money )?do i have/],
  ['subscriptions', /subscri/],
  ['reduce', /(reduce|cut|lower|trim|decrease|cut back|spend less|save money|save more)/],
  ['commitments', /commitment|obligation|fixed cost|biggest (bills?|payments?)|regular payments?/],
  ['top-spending', /(where|what).*(spend|spending|money go)|spend(ing)? (the )?most|biggest expense|largest expense|top (spending|expense)/],
  ['goals', /\bgoals?\b|on track|target/],
  ['debt', /\b(debt|loan|owe|credit card)/],
  ['savings', /saving|emergency|safety net|rainy day/],
  ['income', /income|earn|salary|\bpaid\b|pay ?check/],
  ['patterns', /pattern|insight|notice|suggest|tips?\b|advice|recommend/],
  ['overview', /how am i doing|overview|summary|financial (health|situation|position)|big picture|status/],
];

/**
 * Hindi (Devanagari) and Hinglish phrasings of the same intents. Checked first
 * for non-English messages, and as a fallback for mixed ones.
 */
const INTENT_RULES_IN: [Intent, RegExp][] = [
  ['thanks', /^(shukriya|dhanyavaad|dhanyawad|thanks yaar)|धन्यवाद|शुक्रिया/],
  ['greeting', /^(namaste|namaskar|kaise ho|hello ji)|^नमस्ते|^नमस्कार|^हैलो/],
  ['help', /kya kar sakte|kaise kaam|madad|मदद|क्या कर सकते/],
  ['health', /health score|score kya|kitna score|हेल्थ स्कोर|स्कोर|वित्तीय स्वास्थ्य/],
  ['simulate', /\bagar\b.*\b(bacha|save|jama|daal)|agar main|अगर (मैं )?.*(बचा|जमा|सेव)/],
  ['overspending', /kamai se (zyada|jyada)|income se (zyada|jyada)|कमाई से ज़्यादा|कमाई से ज्यादा|आय से ज़्यादा/],
  ['afford', /afford|kharid sakt|le sakt|(aur|zyada|jyada) kharch kar sakt|ख़रीद सकत|खरीद सकत|ले सकत|खर्च कर सकत/],
  ['save-paycheck', /(salary|tankhwah|pagaar|paycheck).*(kitna|kitni).*(bacha|save)|kitna (save|bacha\w*) karu|kitna bachau|सैलरी से कितना|कितना बचाऊँ|कितना बचाना/],
  ['left', /kitna (paisa )?(bacha|bachi|bache)|kitne paise (bache|hai)|paisa bacha|बचा है|बचे हैं|कितना बचा|कितने पैसे/],
  ['subscriptions', /subscri|सब्सक्रिप्शन/],
  ['reduce', /kam (kaise|karu|karna|kar)|kaise kam|bachat kaise|kharcha ghata|खर्च कम|खर्चे कम|कम कैसे/],
  ['commitments', /commitment|fixed kharch|zimmedari|ज़िम्मेदारी|जिम्मेदारी|तय खर्च/],
  ['top-spending', /sabse (zyada|jyada) kharch|kahan (ja|jaa) raha|kahan kharch|kharcha kahan|सबसे ज़्यादा खर्च|सबसे ज्यादा खर्च|कहाँ खर्च|कहां खर्च|कहाँ जा/],
  ['goals', /\bgoals?\b|lakshya|target|लक्ष्य/],
  ['debt', /\b(karz|karza|loan|emi|udhaar|udhar)\b|कर्ज|क़र्ज़|लोन|उधार/],
  ['savings', /\b(bachat|savings?|emergency fund)\b|बचत|सेविंग/],
  ['income', /\b(kamai|aamdani|salary|income|tankhwah)\b|कमाई|आमदनी|आय|सैलरी|तनख्वाह/],
  ['patterns', /pattern|insight|sujhav|salah|tips?\b|सुझाव|सलाह/],
  ['overview', /kaisa chal|kaisi chal|kaise kar raha|overall|haal|स्थिति|कैसा चल|कैसी चल/],
];

const YES = /^(yes|yeah|yep|sure|ok|okay|please|go on|do it|y|haan|ha|haa|ji|ji haan|theek hai|thik hai|kar do|bilkul)\b|^(हाँ|हां|जी|ठीक है|बिल्कुल)/;
const NO = /^(no|nope|nah|not now|n|nahi|nahin|mat|rehne do)\b|^(नहीं|ना|रहने दो)/;
const MORE = /^(why|how come|explain|tell me more|more|details?|go on|and\??)$/;

function findCategory(q: string): LedgerCategory | undefined {
  return CATEGORY_WORDS.find(([, re]) => re.test(q))?.[0];
}

function findPeriod(q: string): PeriodRef | undefined {
  if (/last month|previous month|pichle mahine|pichhle mahine|पिछले महीने/.test(q)) return 'last';
  if (/this month|so far|right now|currently|is mahine|abhi tak|इस महीने|अभी तक/.test(q)) return 'this';
  return undefined;
}

/** "for 2 years", "in 6 months", "5 saal", "6 mahine mein": a horizon in months. */
function findHorizon(q: string): { months: number; match: string } | undefined {
  const m = /(\d{1,2})\s*(years?|yrs?|saal|sal|वर्ष|साल|months?|mahine|mahina|महीने|महीना)/.exec(q);
  if (!m) return undefined;
  const n = Number(m[1]);
  return { months: /year|yr|saal|sal|वर्ष|साल/.test(m[2]) ? n * 12 : n, match: m[0] };
}

/** Amounts like "$250", "250", "1,200.50", "2k", "5 hazar", "1 lakh". */
function findAmount(q: string): number | undefined {
  return findAmountIn(q)?.amount;
}

function detectIntent(q: string, lang: Lang): Intent | undefined {
  const en = INTENT_RULES.find(([, re]) => re.test(q))?.[0];
  const local = INTENT_RULES_IN.find(([, re]) => re.test(q))?.[0];
  return lang === 'en' ? (en ?? local) : (local ?? en);
}

/** Questions about how much was spent, in English, Hinglish or Hindi. */
const SPENT_TOTAL =
  /how much (have i|did i|i've|i have|i) (spent|spend)|total (spent|spending)|kitna (kharch|kharcha|kharchaa|spend)|(kharch|kharcha|kharche) kitn|kitne (paise )?(kharch|kharche)|कितना खर्च|खर्च(ा|े)? कितन/;

/** "I spent 250 on groceries", "maine 500 ka petrol liya", "मैंने 300 खर्च किए". */
const LOG_EXPENSE =
  /^(i\s+)?(just\s+)?(spent|paid|bought)\b|^(add|log)\s+(an?\s+)?expense|^(maine|mene|aaj|kal)\b.*\b(kharch|diye|diya|liya|li|kharid\w*)\b|^(मैंने|आज|कल).*(खर्च|दिए|लिया|खरीद)/;

// ---- Facts -------------------------------------------------------------------

function facts(p: FinancialProfile, state: ConversationState) {
  const s = summarize(p);
  const entries = ledger(p);
  const thisKey = monthKey(todayIso());
  const income = s.monthlyIncome || state.told?.income || 0;
  const mainStream = [...p.incomes].sort((a, b) => monthlyAmount(b) - monthlyAmount(a))[0];
  return {
    s,
    income,
    incomeIsTold: !s.monthlyIncome && !!state.told?.income,
    entries,
    thisKey,
    thisMonth: inMonth(entries, thisKey),
    lastMonth: inMonth(entries, shiftMonth(thisKey, -1)),
    budget: budgetForMonth(p, thisKey),
    mainStream,
    money: (n: number) => formatMoney(n, p.currency),
  };
}

export type F = ReturnType<typeof facts>;
export type Ctx = { p: FinancialProfile; f: F; state: ConversationState; category?: LedgerCategory; period?: PeriodRef; amount?: number };

const reply = (
  intent: Intent,
  text: string,
  mood: NemoMood,
  extra: Partial<Pick<NemoReply, 'suggestions' | 'actions'>> & { offer?: ConversationState['offer']; pending?: ConversationState['pending'] } = {},
): Omit<NemoReply, 'state'> & { offer?: ConversationState['offer']; pending?: ConversationState['pending'] } => ({
  intent,
  text,
  mood,
  suggestions: extra.suggestions ?? [],
  actions: extra.actions ?? [],
  offer: extra.offer,
  pending: extra.pending,
});

const pct = (n: number) => `${Math.round(n * 100)}%`;
const months = (n: number) => `${n} month${n === 1 ? '' : 's'}`;
const daysLeftInMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
};
const ADD_EXPENSE: NemoAction = { label: 'Add an expense', href: '/money' };
const UPLOAD: NemoAction = { label: 'Upload a statement', href: '/setup/statement' };
const ADD_INCOME: NemoAction = { label: 'Add income', href: '/money' };
const SET_BUDGET: NemoAction = { label: 'Set a budget', href: '/money' };

function entriesFor(f: F, period?: PeriodRef): { list: LedgerEntry[]; label: string } {
  if (period === 'last') return { list: f.lastMonth, label: 'last month' };
  if (period === 'this' || f.thisMonth.length > 0) return { list: f.thisMonth, label: 'this month' };
  if (f.lastMonth.length > 0) return { list: f.lastMonth, label: 'last month' };
  return { list: f.entries, label: 'in everything you’ve tracked' };
}

// ---- Answers -------------------------------------------------------------------

function answerLeft({ f }: Ctx) {
  const { budget, money } = f;
  if (budget.budget > 0) {
    const days = daysLeftInMonth();
    if (budget.remaining >= 0) {
      return reply(
        'left',
        `You have ${money(budget.remaining)} left of your ${money(budget.budget)} budget this month. You’ve spent ${money(budget.spent)} so far (from what you’ve tracked).\n\nThat’s about ${money(budget.remaining / days)} a day for the ${days} days left.`,
        'happy',
        { suggestions: ['Where am I spending most?', 'Can I afford to spend more this month?'] },
      );
    }
    return reply(
      'left',
      `You’re ${money(-budget.remaining)} over your ${money(budget.budget)} budget this month. You’ve spent ${money(budget.spent)} so far (tracked).`,
      'concerned',
      {
        suggestions: ['Where am I spending most?', 'How can I reduce my expenses?'],
        offer: { intent: 'top-spending' },
      },
    );
  }
  if (f.income > 0 && f.thisMonth.length > 0) {
    const spent = sum(f.thisMonth);
    return reply(
      'left',
      `You’ve recorded ${money(spent)} of spending this month. Against your ${money(f.income)} monthly income${f.incomeIsTold ? ' (the figure you told me)' : ''}, that leaves about ${money(f.income - spent)}.\n\nThis only counts expenses you’ve added or uploaded, so the real figure may be lower.`,
      f.income - spent >= 0 ? 'talking' : 'concerned',
      { suggestions: ['Where am I spending most?', 'Help me set a budget'], actions: [SET_BUDGET] },
    );
  }
  if (f.income > 0 && f.s.outgoing > 0) {
    return reply(
      'left',
      `Based on your usual monthly estimates, you’d have ${money(f.income - f.s.outgoing)} left after expenses, debt and commitments.\n\nYou haven’t tracked any spending this month yet, so I can’t tell you what’s actually left right now.`,
      'talking',
      { suggestions: ['How much should I save from my paycheck?'], actions: [ADD_EXPENSE, UPLOAD] },
    );
  }
  if (f.income > 0) {
    return reply(
      'left',
      `Thanks, I’ll use ${money(f.income)} a month${f.incomeIsTold ? ' for this chat' : ''}. I don’t have any of your expenses yet, so I can’t say what’s left. Add what you spend, or upload a statement, and ask me again.`,
      'listening',
      { actions: [ADD_EXPENSE, UPLOAD] },
    );
  }
  return reply('left', 'I don’t know your income yet, so I can’t work out what’s left. Roughly how much do you take home each month?', 'listening', {
    pending: { intent: 'left', need: 'amount' },
    actions: [ADD_INCOME],
  });
}

function answerTopSpending({ f, period }: Ctx) {
  const { list, label } = entriesFor(f, period);
  const money = f.money;
  if (list.length > 0) {
    const totals = totalsByCategory(list);
    const total = sum(list);
    const top = totals.slice(0, 3);
    const lines = top.map((c, i) => `${i + 1}. ${categoryLabel(c.id).label}: ${money(c.total)} (${pct(c.total / total)})`);
    const flexible = top.find((c) => ['shopping', 'entertainment', 'subscriptions', 'other'].includes(c.id));
    return reply(
      'top-spending',
      `Here’s where your money went ${label}, from your tracked expenses (${money(total)} in total):\n\n${lines.join('\n')}${flexible ? `\n\n${categoryLabel(flexible.id).label} is flexible spending. Want ideas to bring it down?` : ''}`,
      'talking',
      {
        suggestions: [flexible ? 'Yes, how can I cut it?' : 'How can I reduce my expenses?', 'And last month?'],
        offer: flexible ? { intent: 'reduce', category: flexible.id } : undefined,
      },
    );
  }
  const planned = f.s.expensesByCategory.filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);
  if (planned.length > 0) {
    const lines = planned
      .slice(0, 3)
      .map((c, i) => `${i + 1}. ${c.label}: ${money(c.amount)} (${pct(c.amount / f.s.monthlyExpenses)})`);
    return reply(
      'top-spending',
      `You haven’t tracked any spending yet, but based on your monthly estimates your biggest costs are:\n\n${lines.join('\n')}`,
      'talking',
      { suggestions: ['How can I reduce my monthly expenses?'], actions: [ADD_EXPENSE, UPLOAD] },
    );
  }
  return reply(
    'top-spending',
    'I don’t have any spending information yet. Add an expense or upload a bank statement and I’ll show you where your money goes.',
    'listening',
    { actions: [ADD_EXPENSE, UPLOAD] },
  );
}

function answerSavePaycheck({ f, state, amount }: Ctx) {
  const money = f.money;
  const stream = f.mainStream;
  const freq = stream ? INCOME_FREQUENCIES.find((x) => x.id === stream.frequency)! : null;
  const paycheck = stream ? parseAmount(stream.amount) : (amount ?? state.told?.paycheck);
  if (!paycheck) {
    return reply('save-paycheck', 'How much is your take-home pay each paycheck? Tell me the amount and I’ll work out a savings plan.', 'listening', {
      pending: { intent: 'save-paycheck', need: 'amount' },
    });
  }
  const perMonth = stream ? monthlyAmount(stream) / paycheck : 1;
  const target = paycheck * 0.2;
  const leftPerPay = f.income > 0 ? (f.income - f.s.outgoing) / perMonth : null;
  const when = freq ? `${freq.label.toLowerCase()} paycheck of ${money(paycheck)}` : `paycheck of ${money(paycheck)}`;
  const safety = f.s.outgoing > 0 && f.s.savings < f.s.outgoing * 3;
  const safetyLine = safety
    ? `\n\nPut it towards a safety net first: you have ${money(f.s.savings)} saved against a 3-month target of ${money(f.s.outgoing * 3)}.`
    : '';

  if (leftPerPay === null || f.s.outgoing === 0) {
    return reply(
      'save-paycheck',
      `A common guide is to save 20%, so ${money(target)} from your ${when}.\n\nI don’t know your expenses yet, so I can’t check that’s realistic.`,
      'talking',
      { actions: [ADD_EXPENSE] },
    );
  }
  if (leftPerPay >= target) {
    return reply(
      'save-paycheck',
      `Aim for 20%: ${money(target)} from your ${when}. After your expenses, debt and commitments you have about ${money(leftPerPay)} left each paycheck, so that’s realistic${leftPerPay > target * 1.5 ? `. You could even save up to ${money(leftPerPay)}` : ''}.${safetyLine}`,
      'happy',
      { suggestions: ['How are my goals doing?', 'Can I afford to spend more this month?'] },
    );
  }
  if (leftPerPay > 0) {
    return reply(
      'save-paycheck',
      `20% would be ${money(target)}, but after your costs you only have about ${money(leftPerPay)} left from each ${when}. Start by saving ${money(leftPerPay * 0.8)} (${pct((leftPerPay * 0.8) / paycheck)}) and build up as you trim spending.${safetyLine}`,
      'talking',
      { suggestions: ['How can I reduce my monthly expenses?'], offer: { intent: 'reduce' } },
    );
  }
  return reply(
    'save-paycheck',
    `Right now your costs (${money(f.s.outgoing)} a month) are higher than your income (${money(f.income)}), so there’s nothing left to save from each paycheck yet. Let’s find some savings first.`,
    'concerned',
    { suggestions: ['How can I reduce my monthly expenses?'], offer: { intent: 'reduce' } },
  );
}

function answerAfford({ f, amount }: Ctx) {
  const money = f.money;
  const room =
    f.budget.budget > 0
      ? { value: f.budget.remaining, what: `left in this month’s budget` }
      : f.income > 0 && f.s.outgoing > 0
        ? { value: f.income - f.s.outgoing, what: 'left over each month (estimated)' }
        : null;
  if (!room) {
    return reply('afford', 'I need your income and expenses to answer that. Add them on the Money tab and ask me again.', 'listening', {
      actions: [ADD_INCOME, ADD_EXPENSE],
    });
  }
  if (!amount) {
    return reply(
      'afford',
      room.value > 0
        ? `You have ${money(room.value)} ${room.what}. How much are you thinking of spending?`
        : `You don’t have room right now: you’re ${money(-room.value)} over (${room.what.replace('left', 'based on what’s left')}). How much were you thinking of spending?`,
      room.value > 0 ? 'listening' : 'concerned',
      { pending: { intent: 'afford', need: 'amount' } },
    );
  }
  if (amount <= room.value) {
    const share = amount / room.value;
    return reply(
      'afford',
      `Yes, ${money(amount)} fits. You have ${money(room.value)} ${room.what}, so you’d still have ${money(room.value - amount)}.${share > 0.6 ? ' It would use most of it though, so keep the rest of the month light.' : ''}`,
      share > 0.6 ? 'talking' : 'happy',
      { suggestions: ['How much should I save from my paycheck?'] },
    );
  }
  const spareSavings = f.s.savings - f.s.outgoing * 3;
  if (spareSavings >= amount) {
    return reply(
      'afford',
      `Not from this month’s money: you have ${money(Math.max(room.value, 0))} ${room.what}. You could cover ${money(amount)} from savings and still keep a 3-month safety net (${money(f.s.savings)} saved).`,
      'thinking',
      {},
    );
  }
  const surplus = f.income - f.s.outgoing;
  return reply(
    'afford',
    `That’s more than you have room for: ${money(Math.max(room.value, 0))} ${room.what}.${surplus > 0 ? ` Saving your full monthly surplus of ${money(surplus)}, you could afford it in about ${months(Math.ceil(amount / surplus))}.` : ''}`,
    'concerned',
    { suggestions: ['How can I reduce my monthly expenses?'], actions: [{ label: 'Create a savings goal', href: '/money' }] },
  );
}

function answerSubscriptions({ p, f, state, amount }: Ctx) {
  const money = f.money;
  const subs = recurringPayments(f.entries).filter((r) => r.category === 'subscriptions');
  const planned = parseAmount(p.expenses.subscriptions);
  if (subs.length > 0) {
    const total = subs.reduce((t, r) => t + r.amount, 0);
    const lines = subs.slice(0, 8).map((r) => `• ${r.name}: ${money(r.amount)}`);
    const biggest = subs[0];
    return reply(
      'subscriptions',
      `I can see ${subs.length} subscription${subs.length > 1 ? 's' : ''} in your transactions, about ${money(total)} a month (${money(total * 12)} a year):\n\n${lines.join('\n')}${planned ? `\n\nYou estimated ${money(planned)} a month in setup.` : ''}\n\nCancelling one you rarely use, like ${biggest.name}, saves ${money(biggest.amount * 12)} a year.`,
      'talking',
      { suggestions: ['How can I reduce my monthly expenses?'] },
    );
  }
  const told = amount ?? state.told?.subscriptions;
  if (planned > 0 || told) {
    const value = planned || told!;
    return reply(
      'subscriptions',
      `${planned ? 'You estimated' : 'You told me'} ${money(value)} a month on subscriptions, which is ${money(value * 12)} a year.${f.income > 0 ? ` That’s ${pct(value / f.income)} of your income.` : ''}\n\nI can’t see individual subscriptions yet. Upload a statement and I’ll list them for you.`,
      'talking',
      { actions: [UPLOAD] },
    );
  }
  return reply('subscriptions', 'I can’t see any subscriptions yet. Roughly how much do you pay for them each month?', 'listening', {
    pending: { intent: 'subscriptions', need: 'amount' },
    actions: [UPLOAD],
  });
}

function answerReduce({ f, category, period }: Ctx) {
  const money = f.money;
  const tracked = entriesFor(f, period);
  const flexibleIds = ['shopping', 'entertainment', 'subscriptions', 'other', 'groceries', 'transport'];
  const source =
    tracked.list.length > 0
      ? totalsByCategory(tracked.list).map((c) => ({ id: c.id, amount: c.total }))
      : f.s.expensesByCategory.map((c) => ({ id: c.id as LedgerCategory, amount: c.amount }));
  const flexible = source
    .filter((c) => flexibleIds.includes(c.id) && c.amount > 0 && (!category || c.id === category))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
  if (flexible.length === 0) {
    return reply(
      'reduce',
      category
        ? `I don’t see any ${categoryLabel(category).label.toLowerCase()} spending to cut.`
        : 'I don’t have enough spending information to suggest cuts yet. Add your expenses or upload a statement.',
      'listening',
      { actions: [ADD_EXPENSE, UPLOAD] },
    );
  }
  const trims = flexible.map((c) => ({ ...c, cut: c.amount * (c.id === 'subscriptions' ? 0.3 : 0.2) }));
  const totalCut = trims.reduce((t, c) => t + c.cut, 0);
  const lines = trims.map(
    (c) => `• ${categoryLabel(c.id).label}: ${money(c.amount)} → cut ${c.id === 'subscriptions' ? '30%' : '20%'} to save ${money(c.cut)}/month`,
  );
  const over = f.budget.categories.filter((c) => c.budget > 0 && c.spent > c.budget);
  const overLine = over.length
    ? `\n\nAlready over budget this month: ${over.map((c) => categoryLabel(c.id as LedgerCategory).label).join(', ')}.`
    : '';
  return reply(
    'reduce',
    `${period && tracked.list.length === 0 ? `I don’t have tracked spending for ${tracked.label}, so this is based on your monthly estimates.\n\n` : ''}Based on ${tracked.list.length > 0 ? `your tracked spending ${tracked.label}` : 'your monthly estimates'}, these are the easiest places to cut:\n\n${lines.join('\n')}\n\nTogether that’s ${money(totalCut)} a month, or ${money(totalCut * 12)} a year.${overLine}\n\nSetting a budget for ${categoryLabel(trims[0].id).label.toLowerCase()} helps it stick.`,
    'talking',
    { actions: [SET_BUDGET], suggestions: ['How much am I spending on subscriptions?'] },
  );
}

function answerCommitments({ p, f }: Ctx) {
  const money = f.money;
  const items = [
    { label: 'Rent or housing', amount: parseAmount(p.expenses.housing) },
    { label: 'Debt repayments', amount: f.s.debtRepayment },
    { label: p.commitmentsNote ? `Other commitments (${p.commitmentsNote})` : 'Other commitments', amount: f.s.commitments },
    { label: 'Utilities & bills', amount: parseAmount(p.expenses.utilities) },
    { label: 'Subscriptions', amount: parseAmount(p.expenses.subscriptions) },
  ]
    .filter((i) => i.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  if (items.length === 0) {
    return reply('commitments', 'You haven’t told me about any fixed costs like rent, bills or debt repayments yet.', 'listening', {
      actions: [{ label: 'Edit financial profile', href: SETUP_HUB }],
    });
  }
  const total = items.reduce((t, i) => t + i.amount, 0);
  const lines = items.map((i) => `• ${i.label}: ${money(i.amount)}`);
  return reply(
    'commitments',
    `Your biggest regular commitments each month, from your profile:\n\n${lines.join('\n')}\n\nThat’s ${money(total)} a month${f.income > 0 ? `, ${pct(total / f.income)} of your income` : ''}.${f.income > 0 && total / f.income > 0.6 ? ' That’s a large share, which leaves less room for flexible spending and saving.' : ''}`,
    'talking',
    { suggestions: ['Am I spending more than I earn?', 'How can I reduce my monthly expenses?'] },
  );
}

function answerOverspending({ f }: Ctx) {
  const money = f.money;
  if (!f.income) {
    return reply('overspending', 'I don’t know your income yet. How much do you take home each month?', 'listening', {
      pending: { intent: 'overspending', need: 'amount' },
    });
  }
  const parts: string[] = [];
  let mood: NemoMood = 'happy';
  if (f.s.outgoing > 0) {
    const diff = f.income - f.s.outgoing;
    parts.push(
      diff >= 0
        ? `No. Based on your estimates, ${money(f.s.outgoing)} goes out each month against ${money(f.income)} coming in, leaving ${money(diff)}.`
        : `Yes. Based on your estimates, ${money(f.s.outgoing)} goes out each month but only ${money(f.income)} comes in: ${money(-diff)} more than you earn.`,
    );
    if (diff < 0) mood = 'concerned';
  }
  if (f.thisMonth.length > 0) {
    const spent = sum(f.thisMonth);
    parts.push(`This month you’ve recorded ${money(spent)} of spending so far (${pct(spent / f.income)} of your income).`);
    if (spent > f.income) mood = 'concerned';
  }
  if (parts.length === 0) {
    return reply('overspending', 'I don’t know your spending yet. Add your expenses or upload a statement and I’ll compare it with your income.', 'listening', {
      actions: [ADD_EXPENSE, UPLOAD],
    });
  }
  return reply('overspending', parts.join('\n\n'), mood, {
    suggestions: mood === 'concerned' ? ['How can I reduce my monthly expenses?'] : ['How much should I save from my paycheck?'],
  });
}

function answerIncome({ p, f }: Ctx) {
  const money = f.money;
  if (p.incomes.length === 0) {
    return f.income
      ? reply('income', `You told me you take home about ${money(f.income)} a month.`, 'talking', { actions: [ADD_INCOME] })
      : reply('income', 'You haven’t added any income yet.', 'listening', { actions: [ADD_INCOME] });
  }
  const lines = p.incomes.map((s) => {
    const freq = INCOME_FREQUENCIES.find((x) => x.id === s.frequency)!;
    return `• ${s.name}: ${money(parseAmount(s.amount))} ${freq.label.toLowerCase()} (≈ ${money(monthlyAmount(s))}/month)`;
  });
  return reply('income', `Your income comes to about ${money(f.income)} a month:\n\n${lines.join('\n')}`, 'talking', {
    suggestions: ['How much should I save from my paycheck?'],
  });
}

function answerSavings({ f }: Ctx) {
  const money = f.money;
  const target = f.s.outgoing * 3;
  const months = f.s.outgoing > 0 ? f.s.savings / f.s.outgoing : null;
  const surplus = f.income - f.s.outgoing;
  return reply(
    'savings',
    `You have ${money(f.s.savings)} in savings.${months !== null ? ` That covers about ${months.toFixed(1)} months of your costs; 3 months (${money(target)}) is a common safety net.` : ''}${f.income > 0 && surplus > 0 ? `\n\nYou have about ${money(surplus)} left over each month (${pct(surplus / f.income)} of income) that could go into savings.` : ''}`,
    months !== null && months >= 3 ? 'happy' : 'talking',
    { suggestions: ['How much should I save from my paycheck?', 'How are my goals doing?'] },
  );
}

function answerGoals({ p, f }: Ctx) {
  const money = f.money;
  if (p.savingsGoals.length === 0) {
    return reply('goals', 'You don’t have any savings goals yet. Want to create one?', 'listening', {
      actions: [{ label: 'Create a goal', href: '/money' }],
    });
  }
  const surplus = f.income - f.s.outgoing;
  const lines = p.savingsGoals.map((g) => {
    const target = parseAmount(g.target);
    const saved = parseAmount(g.saved);
    if (saved >= target) return `• ${g.emoji} ${g.name}: reached! (${money(saved)})`;
    const eta = surplus > 0 ? `, about ${months(Math.ceil((target - saved) / surplus))} at your current surplus` : '';
    return `• ${g.emoji} ${g.name}: ${money(saved)} of ${money(target)} (${pct(saved / target)})${eta}`;
  });
  const reached = p.savingsGoals.some((g) => parseAmount(g.saved) >= parseAmount(g.target));
  return reply('goals', `Here’s how your goals are going:\n\n${lines.join('\n')}`, reached ? 'excited' : 'talking', {
    actions: [{ label: 'Manage goals', href: '/money' }],
  });
}

function answerDebt({ f }: Ctx) {
  const money = f.money;
  if (f.s.debt <= 0) {
    return reply('debt', 'You haven’t told me about any debt. If you have loans or credit cards, add them in your profile.', 'happy', {
      actions: [{ label: 'Edit financial profile', href: SETUP_HUB }],
    });
  }
  const payoff = f.s.debtRepayment > 0 ? Math.ceil(f.s.debt / f.s.debtRepayment) : null;
  return reply(
    'debt',
    `You owe ${money(f.s.debt)} and repay ${money(f.s.debtRepayment)} a month${f.income > 0 ? ` (${pct(f.s.debtRepayment / f.income)} of income)` : ''}.${payoff ? ` At that rate you’d be debt-free in about ${months(payoff)}, ignoring interest.` : ' I don’t know your monthly repayments yet.'}\n\nPaying extra on the highest-interest debt first saves the most.`,
    f.income > 0 && f.s.debtRepayment / f.income > 0.36 ? 'concerned' : 'talking',
    {},
  );
}

function answerCategory({ p, f, category, period }: Ctx) {
  const money = f.money;
  if (!category) return answerTopSpending({ p, f, state: {}, period });
  const label = categoryLabel(category).label;
  const { list, label: when } = entriesFor(f, period);
  const spent = sum(list.filter((e) => e.category === category));
  const budgetLine = f.budget.categories.find((c) => c.id === category);
  const planned = category === 'debt' ? f.s.debtRepayment : parseAmount(p.expenses[category as keyof typeof p.expenses] ?? '');
  const parts: string[] = [];
  if (list.length > 0)
    parts.push(
      spent > 0
        ? `You’ve spent ${money(spent)} on ${label.toLowerCase()} ${when} (tracked).`
        : `You haven’t tracked any ${label.toLowerCase()} spending ${when}.`,
    );
  if (budgetLine && budgetLine.budget > 0 && when === 'this month') {
    parts.push(
      budgetLine.spent > budgetLine.budget
        ? `That’s ${money(budgetLine.spent - budgetLine.budget)} over your ${money(budgetLine.budget)} budget.`
        : `${money(budgetLine.remaining)} left of your ${money(budgetLine.budget)} budget.`,
    );
  }
  if (planned > 0) parts.push(`Your usual estimate is ${money(planned)} a month.`);
  if (parts.length === 0) {
    return reply('category', `I don’t have any ${label.toLowerCase()} spending recorded yet.`, 'listening', { actions: [ADD_EXPENSE] });
  }
  return reply('category', parts.join(' '), budgetLine && budgetLine.spent > budgetLine.budget && budgetLine.budget > 0 ? 'concerned' : 'talking', {
    suggestions: [`How can I cut ${label.toLowerCase()}?`, 'And last month?'],
  });
}

function answerOverview({ p, f }: Ctx) {
  const money = f.money;
  const surplus = f.income - f.s.outgoing;
  const lines = [
    f.income ? `• Income: ${money(f.income)} a month` : '• Income: not added yet',
    f.s.outgoing ? `• Going out: ${money(f.s.outgoing)} a month (estimated)` : '• Expenses: not added yet',
    f.income && f.s.outgoing ? `• Left over: ${money(surplus)} (${pct(surplus / f.income)} of income)` : null,
    `• Savings: ${money(f.s.savings)}${f.s.outgoing ? ` (${(f.s.savings / f.s.outgoing).toFixed(1)} months of costs)` : ''}`,
    f.s.debt > 0 ? `• Debt: ${money(f.s.debt)}` : null,
    f.budget.budget > 0 ? `• This month’s budget: ${money(f.budget.remaining)} left of ${money(f.budget.budget)}` : null,
  ].filter(Boolean);
  const top = insights(p, 1)[0];
  return reply(
    'overview',
    `Here’s your picture right now:\n\n${lines.join('\n')}${top ? `\n\nThe thing I’d look at first: ${top.title.toLowerCase()}. ${top.body}` : ''}`,
    surplus < 0 ? 'concerned' : 'happy',
    { suggestions: ['What patterns do you see?', 'How can I reduce my monthly expenses?'] },
  );
}

function answerPatterns({ p }: Ctx) {
  const list = insights(p, 5);
  if (list.length === 0) {
    return reply('patterns', 'I need a bit more information before I can spot patterns. Add some expenses or upload a statement.', 'listening', {
      actions: [ADD_EXPENSE, UPLOAD],
    });
  }
  return reply(
    'patterns',
    `Here’s what I notice in your numbers:\n\n${list.map((i) => `• ${i.title}. ${i.body}`).join('\n\n')}`,
    list.some((i) => i.tone === 'critical') ? 'concerned' : 'talking',
    { suggestions: ['How can I reduce my monthly expenses?', 'How much should I save from my paycheck?'] },
  );
}

function answerHealth({ p }: Ctx) {
  const h = healthScore(p);
  if (!h) {
    return reply('health', 'I need your income before I can work out a health score. Add it and ask me again.', 'listening', { actions: [ADD_INCOME] });
  }
  const lines = h.factors.map((x) => `• ${x.label}: ${x.score}/100. ${x.detail}`);
  const weakest = [...h.factors].sort((a, b) => a.score - b.score)[0];
  return reply(
    'health',
    `Your financial health score is ${h.score}/100 (${h.label}).\n\n${lines.join('\n')}${weakest.tip ? `\n\nBiggest gain: ${weakest.tip}` : ''}\n\nIt’s a rule of thumb from your own figures, not a credit score.`,
    h.score >= 60 ? 'happy' : 'talking',
    { suggestions: ['How can I reduce my monthly expenses?', 'What if I save more each month?'], actions: [{ label: 'See the full breakdown', href: '/insights' }] },
  );
}

function answerSimulate({ p, f, amount }: Ctx, horizon: number) {
  const money = f.money;
  const monthly = amount ?? Math.max(0, Math.round(f.s.leftOver));
  if (monthly <= 0) {
    return reply('simulate', 'How much would you like to save each month? For example: “what if I save 300 a month for 2 years?”', 'listening', {
      pending: { intent: 'simulate', need: 'amount' },
    });
  }
  const sim = simulate(p, { monthly, cut: 0, annualReturn: 0, months: horizon });
  const goals = sim.goals.map((g) => `• ${g.emoji} ${g.name}: ${g.month ? `about ${formatDuration(g.month)}` : 'not within 50 years at this rate'}`);
  const safety =
    sim.safetyNetMonth === 0
      ? 'You already have a 3-month safety net.'
      : sim.safetyNetMonth
        ? `You’d reach a 3-month safety net (${money(f.s.outgoing * 3)}) in about ${formatDuration(sim.safetyNetMonth)}.`
        : '';
  const tooMuch = f.income > 0 && monthly > Math.max(f.s.leftOver, 0) ? `\n\nNote: that’s more than the ${money(Math.max(f.s.leftOver, 0))} you have left over each month, so you’d need to cut spending to manage it.` : '';
  return reply(
    'simulate',
    `Saving ${money(monthly)} a month, in ${formatDuration(horizon)} you’d have about ${money(sim.end)}, including the ${money(f.s.savings)} you have now (no interest assumed). ${safety}${goals.length ? `\n\nPutting it all towards one goal at a time:\n${goals.join('\n')}` : ''}${tooMuch}\n\nTry interest and spending cuts in the savings simulator on the Insights tab.`,
    tooMuch ? 'thinking' : 'excited',
    { actions: [{ label: 'Open savings simulator', href: '/insights' }], suggestions: ['How can I reduce my monthly expenses?'] },
  );
}

const HELP_TEXT = `I can answer questions about your money using your profile and transactions. Try:

• How much money do I have left this month?
• Where am I spending most?
• Can I afford to spend 200 this month?
• How much am I spending on subscriptions?
• What are my biggest commitments?
• Am I spending more than I earn?
• What’s my financial health score?
• What if I save 300 a month for 2 years?
• I spent 250 on groceries yesterday (I’ll help you add it)

You can write in English, हिन्दी or Hinglish.`;

// ---- Conversation --------------------------------------------------------------

const HANDLERS: Partial<Record<Intent, (ctx: Ctx) => ReturnType<typeof reply>>> = {
  left: answerLeft,
  'top-spending': answerTopSpending,
  'save-paycheck': answerSavePaycheck,
  afford: answerAfford,
  subscriptions: answerSubscriptions,
  reduce: answerReduce,
  commitments: answerCommitments,
  overspending: answerOverspending,
  income: answerIncome,
  savings: answerSavings,
  goals: answerGoals,
  debt: answerDebt,
  category: answerCategory,
  overview: answerOverview,
  patterns: answerPatterns,
  health: answerHealth,
};

const TOPIC_NAMES: Partial<Record<Intent, string>> = {
  left: 'what you had left this month',
  'top-spending': 'where your money goes',
  'save-paycheck': 'saving from your paycheck',
  afford: 'whether you could afford something',
  subscriptions: 'your subscriptions',
  reduce: 'cutting your expenses',
  commitments: 'your regular commitments',
  overspending: 'spending vs income',
  income: 'your income',
  savings: 'your savings',
  goals: 'your goals',
  debt: 'your debt',
  category: 'a spending category',
  overview: 'your overall picture',
  patterns: 'patterns in your spending',
  health: 'your financial health score',
  simulate: 'a savings plan',
};

const topicName = (intent: Intent | undefined, lang: Lang) =>
  intent ? (lang === 'en' ? TOPIC_NAMES[intent] : TOPIC_NAMES_I18N[intent]?.[lang]) : undefined;

export function respond(
  rawQuestion: string,
  p: FinancialProfile,
  state: ConversationState,
  past: PastConversation[],
): NemoReply {
  const lang = replyLang(p.language, rawQuestion, state.lang);
  // Devanagari digits (२५०) read as 250.
  const q = rawQuestion
    .trim()
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)));
  const next: ConversationState = { ...state, pending: undefined, offer: undefined, lang };
  const say = (en: string, local: string) => (lang === 'en' ? en : local);

  // 0. Responsible answers come before anything else.
  const safety = safetyCheck(q, lang);
  if (safety) {
    return finish({ intent: 'safety', text: safety.text, mood: safety.mood, suggestions: safety.suggestions, actions: [] }, next);
  }

  // 0b. "I spent 250 on groceries yesterday": offer to add it as an expense.
  if (LOG_EXPENSE.test(q) && !q.includes('?')) {
    const parsed = parseExpenseText(rawQuestion);
    if (parsed) {
      const amountText = formatMoney(parsed.amount, p.currency);
      const today = todayIso();
      const day =
        parsed.date === today
          ? say('today', lang === 'hi' ? 'आज' : 'aaj')
          : parsed.date === shiftDay(today, -1)
            ? say('yesterday', lang === 'hi' ? 'कल' : 'kal')
            : formatDay(parsed.date);
      const what = lang === 'en' ? categoryLabel(parsed.category).label.toLowerCase() : cat(lang, parsed.category);
      const add: NemoAction = {
        label: lang === 'en' ? 'Add this expense' : smallTalk.addButton(lang),
        href: `/money?add=${encodeURIComponent(rawQuestion.trim())}` as Href,
      };
      return finish(
        {
          intent: 'log-expense',
          text:
            lang === 'en'
              ? `Got it: ${amountText} on ${what}, ${day}${parsed.description ? ` (“${parsed.description}”)` : ''}. Tap below to check it and add it to your expenses.`
              : smallTalk.logged(lang, amountText, what, day),
          mood: 'happy',
          suggestions: [],
          actions: [add],
        },
        next,
      );
    }
  }

  const horizon = findHorizon(q);
  const amount = findAmount(horizon ? q.replace(horizon.match, ' ') : q);
  const category = findCategory(q);
  const period = findPeriod(q);
  let intent = detectIntent(q, lang);

  // 1. Nemo asked for a detail and the user gave a number.
  if (state.pending && amount && (!intent || intent === state.pending.intent)) {
    const told = { ...state.told };
    if (state.pending.intent === 'save-paycheck') told.paycheck = amount;
    else if (state.pending.intent === 'subscriptions') told.subscriptions = amount;
    else if (state.pending.intent !== 'afford' && state.pending.intent !== 'simulate') told.income = amount;
    next.told = told;
    intent = state.pending.intent;
  }
  // 2. "Yes" to an offered next step.
  else if (!intent && YES.test(q) && state.offer) {
    intent = state.offer.intent;
  } else if (!intent && NO.test(q) && (state.offer || state.pending)) {
    return finish(
      {
        intent: 'thanks',
        text: lang === 'en' ? 'No problem. What else would you like to know?' : smallTalk.no(lang),
        mood: 'idle',
        suggestions: lang === 'en' ? ['What patterns do you see?', 'How am I doing overall?'] : smallTalk.suggestions(lang),
        actions: [],
      },
      next,
    );
  }
  // 3. "How much did I spend?" / "kitna kharcha hua?": the spending total, or one category's.
  else if (!intent && SPENT_TOTAL.test(q)) {
    intent = category ? 'category' : 'left';
  }
  // 4. Follow-ups: "what about transport?", "and last month?", "why?", "aur pichle mahine?"
  else if (!intent && state.lastIntent && (category || period || MORE.test(q) || /^(what|how) about|^and\b|^aur\b|^और/.test(q))) {
    intent = category && !['top-spending', 'reduce', 'category'].includes(state.lastIntent) ? 'category' : state.lastIntent;
  }
  // 5. Only a category mentioned.
  else if (!intent && category) {
    intent = 'category';
  }

  const ctx: Ctx = {
    p,
    f: facts(p, next),
    state: next,
    category: category ?? (intent === state.lastIntent ? state.lastCategory : undefined) ?? state.offer?.category,
    period: period ?? (intent === state.lastIntent ? state.lastPeriod : undefined),
    amount,
  };
  const months = horizon?.months ?? 12;
  const name = p.name.split(' ')[0] || say('there', lang === 'hi' ? 'जी' : 'ji');

  if (intent === 'greeting') {
    const topic = past[0]?.topics.map((t) => topicName(t, lang)).find(Boolean);
    return finish(
      {
        intent,
        text:
          lang === 'en'
            ? `Hi ${name}! ${topic ? `Last time we talked about ${topic}. Want to pick that up, or ask something new?` : 'What would you like to know about your money?'}`
            : smallTalk.greeting(lang, name, topic),
        mood: 'waving',
        suggestions: lang === 'en' ? ['How much do I have left this month?', 'Where am I spending most?'] : smallTalk.suggestions(lang),
        actions: [],
      },
      next,
    );
  }
  if (intent === 'thanks') {
    return finish(
      {
        intent,
        text: lang === 'en' ? 'Anytime! Ask me whenever something changes.' : smallTalk.thanks(lang),
        mood: 'happy',
        suggestions: lang === 'en' ? ['What patterns do you see?'] : [],
        actions: [],
      },
      next,
    );
  }
  if (intent === 'help') {
    return finish({ intent, text: lang === 'en' ? HELP_TEXT : smallTalk.help(lang), mood: 'talking', suggestions: [], actions: [] }, next);
  }
  if (intent === 'memory') {
    const items = past.slice(0, 5).map((c) => `• ${c.title}`);
    const text =
      lang === 'en'
        ? items.length
          ? `Here’s what we’ve talked about recently:\n\n${items.join('\n')}\n\nYou can reopen any of these from the conversation list.`
          : 'This is our first conversation!'
        : items.length
          ? smallTalk.memory(lang, items.join('\n'))
          : smallTalk.memoryEmpty(lang);
    return finish({ intent, text, mood: 'thinking', suggestions: [], actions: [] }, next);
  }

  const local = lang !== 'en' && intent ? LOCAL_HANDLERS[intent] : undefined;
  const english = intent === 'simulate' ? (c: Ctx) => answerSimulate(c, months) : intent ? HANDLERS[intent] : undefined;
  if (!local && !english) {
    const topic = topicName(state.lastIntent, lang);
    return finish(
      {
        intent: 'unknown',
        text:
          lang === 'en'
            ? `I’m not sure I understood that. I can help with your income, spending, budgets, savings, goals and debt.${state.lastIntent ? ` Were you asking about ${topic ?? 'the same thing'}?` : ''}`
            : smallTalk.unknown(lang, topic),
        mood: 'thinking',
        suggestions: lang === 'en' ? ['How much do I have left this month?', 'Where am I spending most?', 'What can you do?'] : smallTalk.suggestions(lang),
        actions: [],
      },
      next,
    );
  }

  const r: LocalReply = local ? local(ctx, lang as Exclude<Lang, 'en'>, months) : english!(ctx);
  next.lastIntent = r.intent;
  next.lastCategory = ctx.category;
  next.lastPeriod = ctx.period;
  next.pending = r.pending;
  next.offer = r.offer;
  return finish(r, next);
}

const shiftDay = (iso: string, days: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function finish(r: Omit<NemoReply, 'state'> & { offer?: unknown; pending?: unknown }, state: ConversationState): NemoReply {
  return { text: r.text, mood: r.mood, suggestions: r.suggestions, actions: r.actions, intent: r.intent, state };
}

/** Nemo's first message in a new conversation, using what was discussed before. */
export function opening(p: FinancialProfile, past: PastConversation[]): { text: string; mood: NemoMood; suggestions: string[] } {
  const name = p.name.split(' ')[0] || 'there';
  if (p.language === 'hi' || p.language === 'hinglish') {
    const lang = p.language;
    const topic = past[0]?.topics.map((t) => topicName(t, lang)).find(Boolean);
    return { text: smallTalk.greeting(lang, name, topic), mood: 'waving', suggestions: smallTalk.suggestions(lang) };
  }
  const lastTopic = past[0]?.topics.map((t) => TOPIC_NAMES[t]).find(Boolean);
  const top = insights(p, 1)[0];
  const line = lastTopic
    ? `Last time we talked about ${lastTopic}.`
    : top
      ? `One thing I noticed: ${top.title.toLowerCase()}.`
      : '';
  return {
    text: `Hi ${name}! ${line} What would you like to know? You can also ask in हिन्दी or Hinglish.`.replace('  ', ' '),
    mood: 'waving',
    suggestions: [
      'How much money do I have left this month?',
      'Where am I spending most of my money?',
      'What’s my financial health score?',
      'Can I afford to spend more this month?',
      'How much am I spending on subscriptions?',
      'What are my biggest financial commitments?',
      'Am I spending more than I earn?',
      'Kitna paisa bacha hai?',
    ],
  };
}
