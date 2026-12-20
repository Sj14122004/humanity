import type { Transaction } from './profile';
import { categorize, looksLikeIncome } from './transactions';

/** Text pulled from a PDF page by the reader, grouped into visual lines. */
export type PdfCell = { x: number; str: string };
export type PdfLine = { cells: PdfCell[] };
export type PdfPage = { lines: PdfLine[] };

export type ParseResult =
  | { ok: true; transactions: Transaction[] }
  | { ok: false; reason: 'no-text' | 'no-transactions' };

// ---- Patterns --------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';

const DATE_PATTERNS: RegExp[] = [
  /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, // 2026-01-31
  /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/, // 31/01/2026 or 01/31/26
  new RegExp(`\\b(\\d{1,2})[\\s-]${MON}[\\s-,]*(\\d{2,4})?\\b`, 'i'), // 31 Jan 2026
  new RegExp(`\\b${MON}\\s+(\\d{1,2}),?\\s*(\\d{4})?\\b`, 'i'), // Jan 31, 2026
];

/** A money amount with cents, optionally with currency, sign, brackets or CR/DR. */
const AMOUNT =
  /^(?<neg>-|\()?\s*(?:[$€£¥₹]|rs\.?|inr|usd|eur|gbp)?\s*(?<num>\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})|\d+\.\d{2})\s*\)?\s*(?<tag>cr|dr|-)?$/i;

const SKIP_LINE =
  /\b(opening balance|closing balance|balance (brought|carried) forward|brought forward|carried forward|total|statement period|page \d|account (number|summary))\b/i;

const HEADER_DEBIT = /\b(debit|debits|withdrawal|withdrawals|paid out|money out|out)\b/i;
const HEADER_CREDIT = /\b(credit|credits|deposit|deposits|paid in|money in|in)\b/i;
const HEADER_BALANCE = /\bbalance\b/i;

// ---- Helpers ---------------------------------------------------------------

type RawDate = { y?: number; a: number; b: number; textMonth: boolean; text: string };

function findDate(text: string): { raw: RawDate; index: number; length: number } | null {
  for (const [i, re] of DATE_PATTERNS.entries()) {
    const m = re.exec(text);
    if (!m) continue;
    const at = { index: m.index, length: m[0].length };
    if (i === 0) return { raw: { y: +m[1], a: +m[3], b: +m[2], textMonth: true, text: m[0] }, ...at };
    if (i === 1) {
      const year = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return { raw: { y: year, a: +m[1], b: +m[2], textMonth: false, text: m[0] }, ...at };
    }
    if (i === 2) {
      const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
      const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined;
      return { raw: { y: year, a: +m[1], b: month, textMonth: true, text: m[0] }, ...at };
    }
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1;
    return { raw: { y: m[3] ? +m[3] : undefined, a: +m[2], b: month, textMonth: true, text: m[0] }, ...at };
  }
  return null;
}

function parseAmountCell(str: string) {
  const m = AMOUNT.exec(str.trim());
  if (!m?.groups) return null;
  const value = Number(m.groups.num.replace(/[,\s]/g, ''));
  if (!Number.isFinite(value)) return null;
  const tag = m.groups.tag?.toLowerCase();
  const negative = !!m.groups.neg || tag === 'dr' || tag === '-';
  return { value, sign: tag === 'cr' ? 1 : negative ? -1 : 0 };
}

const lineText = (line: PdfLine) => line.cells.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim();

type Columns = { debit?: number; credit?: number; balance?: number };

/** Finds the x position of the debit / credit / balance columns from a header row. */
function findColumns(line: PdfLine): Columns | null {
  const cols: Columns = {};
  for (const c of line.cells) {
    const s = c.str.trim();
    if (s.length > 20) continue;
    if (HEADER_BALANCE.test(s)) cols.balance = c.x;
    else if (HEADER_DEBIT.test(s)) cols.debit = c.x;
    else if (HEADER_CREDIT.test(s)) cols.credit = c.x;
  }
  return cols.debit !== undefined && cols.credit !== undefined ? cols : null;
}

function nearestColumn(x: number, cols: Columns) {
  let best: keyof Columns | null = null;
  let dist = Infinity;
  for (const key of ['debit', 'credit', 'balance'] as const) {
    const cx = cols[key];
    if (cx === undefined) continue;
    const d = Math.abs(cx - x);
    if (d < dist) {
      dist = d;
      best = key;
    }
  }
  return best;
}

// ---- Parser ----------------------------------------------------------------

type Draft = {
  date: RawDate;
  description: string;
  amount: number;
  /** +1 money in, -1 money out, 0 unknown yet. */
  sign: number;
  balance: number | null;
};

/**
 * Reads transactions from the text of a bank statement.
 * Works with the common layouts: a date, a description, and one or more
 * amounts (amount, or debit / credit columns, usually followed by a balance).
 */
export function parseStatement(pages: PdfPage[]): ParseResult {
  const allText = pages.flatMap((p) => p.lines.map(lineText)).join('');
  if (allText.replace(/\s/g, '').length < 40) return { ok: false, reason: 'no-text' };

  const drafts: Draft[] = [];
  let columns: Columns | null = null;
  let lastDate: RawDate | null = null;
  let previousBalance: number | null = null;

  for (const page of pages) {
    for (const line of page.lines) {
      const text = lineText(line);
      if (!text) continue;

      const header = findColumns(line);
      if (header) {
        columns = header;
        continue;
      }
      if (SKIP_LINE.test(text)) {
        // Remember an opening/brought-forward balance to work out signs later.
        const amounts = line.cells.map((c) => parseAmountCell(c.str)).filter((a) => a !== null);
        if (/opening|brought forward/i.test(text) && amounts.length) {
          previousBalance = amounts[amounts.length - 1].value;
        }
        continue;
      }

      const amountCells = line.cells
        .map((c) => ({ cell: c, amount: parseAmountCell(c.str) }))
        .filter((a): a is { cell: PdfCell; amount: NonNullable<ReturnType<typeof parseAmountCell>> } =>
          a.amount !== null,
        );

      const found = findDate(text);
      const date = found?.raw ?? null;

      if (amountCells.length === 0) {
        // A wrapped description line: attach it to the transaction above.
        const last = drafts[drafts.length - 1];
        if (last && !date && text.length < 80) last.description = `${last.description} ${text}`.trim();
        continue;
      }
      if (!date && !lastDate) continue; // amounts before any transaction (summary boxes)
      if (date) lastDate = date;

      // Description: the non-amount text, minus the date.
      let description = line.cells
        .filter((c) => !amountCells.some((a) => a.cell === c))
        .map((c) => c.str)
        .join(' ');
      if (found) description = description.replace(found.raw.text, ' ');
      description = description.replace(/\s+/g, ' ').trim();
      if (!description) description = 'Transaction';

      // Work out the transaction amount, its direction and the balance.
      let amount = amountCells[0].amount.value;
      let sign = amountCells[0].amount.sign;
      let balance: number | null = null;

      if (columns) {
        for (const { cell, amount: a } of amountCells) {
          const col = nearestColumn(cell.x, columns);
          if (col === 'balance') balance = a.value;
          else if (col === 'debit' && a.value > 0) {
            amount = a.value;
            sign = -1;
          } else if (col === 'credit' && a.value > 0) {
            amount = a.value;
            sign = 1;
          }
        }
      } else if (amountCells.length >= 2) {
        balance = amountCells[amountCells.length - 1].amount.value;
      }

      drafts.push({ date: (date ?? lastDate)!, description, amount, sign, balance });
    }
  }

  if (drafts.length === 0) return { ok: false, reason: 'no-transactions' };

  // Fill in unknown directions using the change in running balance, then keywords.
  for (const d of drafts) {
    if (d.sign === 0 && d.balance !== null && previousBalance !== null) {
      const delta = d.balance - previousBalance;
      if (Math.abs(Math.abs(delta) - d.amount) < 0.011) d.sign = delta > 0 ? 1 : -1;
    }
    if (d.sign === 0) d.sign = looksLikeIncome(d.description) ? 1 : -1;
    if (d.balance !== null) previousBalance = d.balance;
  }

  const dayFirst = detectDayFirst(drafts.map((d) => d.date));
  const fallbackYear = drafts.find((d) => d.date.y)?.date.y ?? new Date().getFullYear();

  const transactions: Transaction[] = drafts.map((d, i) => {
    const type = d.sign > 0 ? 'income' : 'expense';
    return {
      id: `t${i}`,
      date: toIso(d.date, dayFirst, fallbackYear),
      description: d.description,
      amount: d.amount,
      type,
      category: categorize(d.description, type),
      excluded: false,
    };
  });
  return { ok: true, transactions };
}

/** For numeric dates like 03/04/2026, decide whether the day or the month comes first. */
function detectDayFirst(dates: RawDate[]) {
  const numeric = dates.filter((d) => !d.textMonth);
  if (numeric.some((d) => d.a > 12)) return true;
  if (numeric.some((d) => d.b > 12)) return false;
  return true;
}

function toIso(d: RawDate, dayFirst: boolean, fallbackYear: number) {
  const [day, month] = d.textMonth || dayFirst ? [d.a, d.b] : [d.b, d.a];
  const year = d.y ?? fallbackYear;
  if (month < 1 || month > 12 || day < 1 || day > 31) return d.text;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
