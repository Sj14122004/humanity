import { fromIsoDate, toIsoDate, todayIso } from './ledger';
import { EXPENSE_CATEGORIES, newId, type ExpenseCategory, type ExpenseEntry } from './profile';
import { categorize } from './transactions';

/**
 * Turns plain-language notes into expenses:
 *   "spent 250 on groceries yesterday", "uber 180", "kal 500 ka petrol",
 *   "मैंने आज 300 रुपये सब्ज़ी पर खर्च किए".
 * Also reads pasted lists and CSV rows for bulk import.
 */

export type ParsedExpense = {
  amount: number;
  category: ExpenseCategory;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** The category came from a keyword, not a guess. */
  categorySure: boolean;
};

const DEVANAGARI_DIGITS = /[०-९]/g;
const normalize = (text: string) =>
  text.replace(DEVANAGARI_DIGITS, (d) => String('०१२३४५६७८९'.indexOf(d))).replace(/\s+/g, ' ').trim();

// ---- Categories ---------------------------------------------------------------

/** Everyday words (English, Hinglish, Hindi), checked before merchant rules. */
const CATEGORY_WORDS: [ExpenseCategory, RegExp][] = [
  ['housing', /\b(rent|kiraya|kiraaya|mortgage|landlord|society maintenance)\b|किराया|मकान/i],
  ['groceries', /\b(grocer(y|ies)|sabzi|sabji|kirana|ration|vegetables?|fruits?|milk|doodh|supermarket)\b|सब्ज़ी|सब्जी|राशन|किराना|दूध/i],
  ['transport', /\b(petrol|diesel|fuel|uber|ola|rapido|auto|cab|taxi|metro|bus|train|parking|toll|fastag)\b|पेट्रोल|ऑटो|बस|मेट्रो|किराया गाड़ी/i],
  ['utilities', /\b(electricity|bijli|water bill|gas bill|wifi|broadband|internet|recharge|phone bill|mobile bill|bills?)\b|बिजली|बिल|रिचार्ज/i],
  ['subscriptions', /\b(netflix|spotify|prime|hotstar|youtube premium|subscription|membership)\b|सब्सक्रिप्शन/i],
  ['entertainment', /\b(movie|cinema|restaurant|dinner|lunch|breakfast|coffee|chai|party|swiggy|zomato|pizza|eating out|khana|drinks)\b|खाना|फिल्म|पार्टी|चाय/i],
  ['healthcare', /\b(medicine|dawai|dawa|doctor|hospital|pharmacy|chemist|clinic|dentist|medical)\b|दवाई|दवा|डॉक्टर|अस्पताल/i],
  ['shopping', /\b(shopping|clothes|kapde|kapda|shoes|amazon|flipkart|myntra|gift)\b|कपड़े|कपड़ा|जूते|शॉपिंग/i],
];

export function guessCategory(text: string): { category: ExpenseCategory; sure: boolean } {
  const word = CATEGORY_WORDS.find(([, re]) => re.test(text))?.[0];
  if (word) return { category: word, sure: true };
  const label = EXPENSE_CATEGORIES.find((c) => new RegExp(`\\b${c.id}\\b`, 'i').test(text));
  if (label) return { category: label.id, sure: true };
  const rule = categorize(text, 'expense');
  if (EXPENSE_CATEGORIES.some((c) => c.id === rule)) return { category: rule as ExpenseCategory, sure: rule !== 'other' };
  return { category: 'other', sure: false };
}

// ---- Dates --------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const addDays = (iso: string, days: number) => {
  const d = fromIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
};

/** A date with no year that would be in the future belongs to last year. */
function build(y: number | null, m: number, d: number, today: string): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const year = y === null ? Number(today.slice(0, 4)) : y < 100 ? 2000 + y : y;
  const iso = toIsoDate(new Date(year, m - 1, d));
  return y === null && iso > today ? toIsoDate(new Date(year - 1, m - 1, d)) : iso;
}

type DateMatch = { iso: string; match: string };

/** Finds a date in free text. `dayFirst` reads 03/04 as 3 April. */
export function findDate(text: string, today = todayIso(), dayFirst = true): DateMatch | null {
  const t = text.toLowerCase();
  let m: RegExpExecArray | null;

  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) {
    const iso = build(+m[1], +m[2], +m[3], today);
    if (iso) return { iso, match: m[0] };
  }
  // 03/04, 03-04-2026, 03.04.26 (dots only with a year, so "1.5k" isn't a date).
  if ((m = /\b(\d{1,2})(?:[/-](\d{1,2})(?:[/-](\d{2,4}))?|\.(\d{1,2})\.(\d{2,4}))\b(?![.,]\d)/.exec(t))) {
    if (m[4]) [m[2], m[3]] = [m[4], m[5]];
    const [a, b] = [+m[1], +m[2]];
    const [day, month] = dayFirst || b > 12 ? [a, b] : [b, a];
    const iso = build(m[3] ? +m[3] : null, month, day, today);
    if (iso) return { iso, match: m[0] };
  }
  const monthRe = MONTHS.join('|');
  if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthRe})[a-z]*\\.?(?:,?\\s+(\\d{4}))?`).exec(t))) {
    const iso = build(m[3] ? +m[3] : null, MONTHS.indexOf(m[2]) + 1, +m[1], today);
    if (iso) return { iso, match: m[0] };
  }
  if ((m = new RegExp(`\\b(${monthRe})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`).exec(t))) {
    const iso = build(m[3] ? +m[3] : null, MONTHS.indexOf(m[1]) + 1, +m[2], today);
    if (iso) return { iso, match: m[0] };
  }
  if ((m = /\b(day before yesterday|parso|parson)\b|परसों/.exec(t))) return { iso: addDays(today, -2), match: m[0] };
  if ((m = /\b(yesterday|kal|last night)\b|कल/.exec(t))) return { iso: addDays(today, -1), match: m[0] };
  if ((m = /\b(today|aaj|tonight|this morning)\b|आज/.exec(t))) return { iso: today, match: m[0] };
  if ((m = /\b(\d{1,2})\s*(days?|din)\s*(ago|pehle|pahle)\b/.exec(t))) return { iso: addDays(today, -+m[1]), match: m[0] };
  if ((m = new RegExp(`\\b(?:last\\s+|on\\s+)?(${WEEKDAYS.join('|')})\\b`).exec(t))) {
    const target = WEEKDAYS.indexOf(m[1]);
    const back = (fromIsoDate(today).getDay() - target + 7) % 7;
    return { iso: addDays(today, -(back || (/last/.test(m[0]) ? 7 : 0))), match: m[0] };
  }
  return null;
}

// ---- Amounts ------------------------------------------------------------------

type AmountMatch = { amount: number; match: string };

/** "₹250", "rs 1,200", "1.5k", "2 hazar", "1 lakh", "250 rupees". */
export function findAmount(text: string): AmountMatch | null {
  const re =
    /(?:(?:rs\.?|inr|₹|\$|€|£|¥)\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:(k|hazar|hazaar|hajar|thousand|lakh|lac)(?![a-z])|(हज़ार|हजार|लाख))?\s*(?:rs\.?|rupees?|rupaye|rupay|रुपये|रुपए|bucks|dollars?)?/gi;
  const found: { amount: number; match: string; marked: boolean }[] = [];
  for (const m of text.matchAll(re)) {
    const base = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(base) || base <= 0) continue;
    const unit = (m[2] ?? m[3] ?? '').toLowerCase();
    const mult = /^(k|hazar|hazaar|hajar|thousand|हज़ार|हजार)$/.test(unit) ? 1000 : /^(lakh|lac|लाख)$/.test(unit) ? 100000 : 1;
    found.push({ amount: base * mult, match: m[0], marked: /[₹$€£¥]|rs|inr|rupe|rupa|रुप/i.test(m[0]) || mult > 1 });
  }
  const best = found.find((f) => f.marked) ?? found[0];
  return best ? { amount: Math.round(best.amount * 100) / 100, match: best.match } : null;
}

// ---- One note -------------------------------------------------------------------

/** Words that carry no meaning in a description, in English, Hinglish and Hindi. */
const FILLER = new Set(
  `i my me spent spend paid pay paying bought buy got for on at of the a an to in with and rs rs. inr rupee rupees rupaye rupay
  maine mene ne ka ke ki ko pe par me mein liya liye li diya diye kiya kiye kharcha kharch kharche kharid kharida kharidi
  hai tha thi the was today yesterday aaj kal parso ago din pehle pahle this morning last night just
  मैंने का की के पर में खर्च किए किया किये लिया दिए रुपये रुपए आज कल परसों है था थी`.split(/\s+/),
);

/** Keeps the meaningful words: "spent 250 on swiggy dinner" → "Swiggy dinner". */
const tidy = (s: string) => {
  const words = s
    .replace(/[₹$€£¥]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[^0-9A-Za-z\u0900-\u097F&]+|[^0-9A-Za-z\u0900-\u097F&]+$/g, ''))
    .filter((w) => w && !FILLER.has(w.toLowerCase()));
  const t = words.join(' ');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
};

/** Null when there's no amount to record. */
export function parseExpenseText(raw: string, today = todayIso(), dayFirst = true): ParsedExpense | null {
  const text = normalize(raw);
  if (!text) return null;
  const date = findDate(text, today, dayFirst);
  const rest = date ? text.replace(date.match, ' ') : text;
  const amount = findAmount(rest);
  if (!amount) return null;
  const { category, sure } = guessCategory(text);
  const description = tidy(rest.replace(amount.match, ' ')) || EXPENSE_CATEGORIES.find((c) => c.id === category)!.label;
  return { amount: amount.amount, category, date: date?.iso ?? today, description, categorySure: sure };
}

export const toEntry = (p: ParsedExpense): ExpenseEntry => ({
  id: newId(),
  amount: String(p.amount),
  category: p.category,
  date: p.date,
  description: p.description,
});

/** Does this look like money coming in rather than going out? */
export const soundsLikeIncome = (text: string) =>
  /\b(got paid|received|salary (came|credited|aayi)|refund|cashback|credited|mila|mili)\b|मिला|मिली|सैलरी आई/i.test(text);

// ---- Many notes (bulk import) ---------------------------------------------------

export type BulkRow = ParsedExpense & { id: string; raw: string };
export type BulkResult = { rows: BulkRow[]; skipped: string[] };

const AMOUNT_CELL = /^[-+(]?\s*(?:rs\.?|inr|₹|\$|€|£|¥)?\s*\d[\d,]*(?:\.\d+)?\)?\s*(?:cr|dr)?$/i;
const HEADER = /\b(date|amount|description|narration|category|debit|credit)\b/i;

/** One row of a CSV / spreadsheet paste: date, description, amount, optional category. */
function parseCells(cells: string[], today: string, dayFirst: boolean): ParsedExpense | null {
  const clean = cells.map((c) => c.trim().replace(/^"|"$/g, '')).filter(Boolean);
  let date: string | null = null;
  let amount: number | null = null;
  let category: { category: ExpenseCategory; sure: boolean } | null = null;
  const words: string[] = [];
  for (const cell of clean) {
    const d: DateMatch | null = !date ? findDate(cell, today, dayFirst) : null;
    if (d && d.match.length >= cell.length - 2) {
      date = d.iso;
      continue;
    }
    if (AMOUNT_CELL.test(cell)) {
      const n = Number(cell.replace(/[^\d.]/g, ''));
      if (amount === null && n > 0) amount = n;
      continue;
    }
    const named = EXPENSE_CATEGORIES.find((c) => c.id === cell.toLowerCase() || c.label.toLowerCase() === cell.toLowerCase());
    if (named) {
      category = { category: named.id, sure: true };
      continue;
    }
    words.push(cell);
  }
  if (amount === null) return null;
  const description = words.sort((a, b) => b.length - a.length)[0] ?? '';
  const guess = category ?? guessCategory(description);
  return {
    amount,
    date: date ?? today,
    category: guess.category,
    categorySure: guess.sure,
    description: description || EXPENSE_CATEGORIES.find((c) => c.id === guess.category)!.label,
  };
}

/**
 * Splits a pasted row on tabs, semicolons or pipes, or on commas outside quotes.
 * Comma splitting re-joins thousands separators ("1,200" or "1,20,000").
 */
function splitRow(raw: string) {
  if (/[\t;|]/.test(raw)) return raw.split(/[\t;|]/);
  const parts = raw.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev !== undefined && /^\s*[₹$€£]?\s*\d{1,3}(,\d{2,3})*$/.test(prev) && /^\d{2,3}(\.\d+)?$/.test(part)) {
      out[out.length - 1] = `${prev},${part}`;
    } else out.push(part);
  }
  return out;
}

export function parseBulk(text: string, today = todayIso(), dayFirst = true): BulkResult {
  const rows: BulkRow[] = [];
  const skipped: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw) continue;
    const cells = splitRow(raw);
    // A header row from a spreadsheet: skip quietly.
    if (cells.length >= 2 && HEADER.test(raw) && !/\d{2,}/.test(raw)) continue;
    const parsed = cells.length >= 2 ? (parseCells(cells, today, dayFirst) ?? parseExpenseText(raw, today, dayFirst)) : parseExpenseText(raw, today, dayFirst);
    if (parsed) rows.push({ ...parsed, id: newId(), raw });
    else skipped.push(raw);
  }
  return { rows, skipped };
}
