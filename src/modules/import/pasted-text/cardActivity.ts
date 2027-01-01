import type { IsoDate } from '../../../lib/domain/types';

/**
 * Card activity copied from a card issuer's website (the "recent activity" list). Each
 * transaction is a block with selection and expand controls around it:
 *
 *   Select SHOP NAME LONDON
 *   28 Dec
 *   SHOP NAME LONDON            (sometimes a markdown link: [SHOP NAME LONDON](https://…))
 *   £11.29
 *   Expand SHOP NAME LONDON
 *
 * Refunds and payments carry a `Credit` line and a negative amount (`-£115.20`). Card sites list
 * what is owed, so a charge is a plain amount and a credit is negative. Ledger stores money terms
 * for every account (spending negative), so the signs are flipped on the way in, here and nowhere
 * else: charge -> negative, credit -> positive.
 */

export interface CardActivityEntry {
  date: IsoDate;
  description: string;
  /** Money terms: negative for a charge, positive for a credit. */
  amount: number;
}

export interface CardActivityParse {
  entries: CardActivityEntry[];
  warnings: string[];
}

/** Turns a day and month number (1-12) into an ISO date, choosing the year. */
export type ResolveDate = (day: number, month: number, year?: number) => IsoDate | null;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SELECT = /^select\s+(.+)$/i;
const EXPAND = /^expand\s+/i;
const DATE_LINE = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/i;
const AMOUNT_LINE = /^(-)?\s*([£$€])?\s*(-)?\s*(\d[\d,]*(?:\.\d{1,2})?)$/;
const CREDIT_MARKER = /^credit$/i;
const MARKDOWN_LINK = /^\[(.+)\]\([^)]*\)$/;

function clean(line: string): string {
  return line
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether `text` looks like this layout: a `Select …` line and an `Expand …` line. */
export function looksLikeCardActivity(text: string): boolean {
  const lines = text.split(/\r\n|\r|\n/).map(clean);
  return lines.some((l) => SELECT.test(l)) && lines.some((l) => EXPAND.test(l));
}

interface Block {
  title: string;
  date: IsoDate | null;
  credit: boolean;
  description: string | null;
  amount: number | null;
}

export function parseCardActivity(text: string, resolveDate: ResolveDate): CardActivityParse {
  const entries: CardActivityEntry[] = [];
  let skipped = 0;
  let block: Block | null = null;

  const finish = () => {
    if (!block) return;
    if (block.date && block.amount !== null) {
      // Plain amount = charge (money out); negative amount or a Credit marker = money in.
      const magnitude = Math.abs(block.amount);
      const isCredit = block.credit || block.amount < 0;
      entries.push({
        date: block.date,
        description: block.description ?? block.title,
        amount: isCredit ? magnitude : -magnitude,
      });
    } else skipped++;
    block = null;
  };

  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = clean(raw);
    if (line === '') continue;
    const select = line.match(SELECT);
    if (select) {
      finish();
      block = { title: select[1]!, date: null, credit: false, description: null, amount: null };
      continue;
    }
    if (!block) continue;
    if (EXPAND.test(line)) {
      finish();
      continue;
    }
    const date = line.match(DATE_LINE);
    if (date && block.date === null) {
      const month = MONTHS.indexOf(date[2]!.toLowerCase()) + 1;
      if (month > 0) {
        block.date = resolveDate(Number(date[1]), month, date[3] ? Number(date[3]) : undefined);
        continue;
      }
    }
    if (CREDIT_MARKER.test(line)) {
      block.credit = true;
      continue;
    }
    const money = line.match(AMOUNT_LINE);
    if (money && (money[2] || money[1] || money[3]) && block.amount === null) {
      const value = Number(money[4]!.replace(/,/g, ''));
      block.amount = money[1] || money[3] ? -value : value;
      continue;
    }
    if (block.description === null) block.description = line.match(MARKDOWN_LINK)?.[1] ?? line;
  }
  finish();

  const warnings =
    skipped > 0
      ? [
          `${skipped} entr${skipped === 1 ? 'y' : 'ies'} without a date or amount ${skipped === 1 ? 'was' : 'were'} skipped.`,
        ]
      : [];
  return { entries, warnings };
}
