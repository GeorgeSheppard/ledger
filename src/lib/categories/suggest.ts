import type { Transaction } from '../domain/types';

/**
 * Guesses the category of a new transaction from past ones, in this order:
 * 1. Note: past transactions (every account) grouped by trimmed, case-insensitive exact note; the
 *    most common category wins.
 * 2. Amount: when the note gives nothing, an exact amount (to the cent, sign included) seen in the
 *    target account's own categorised history. Only used when every such past transaction has the
 *    same category; if the amount maps to several categories there is no guess.
 * Rows without a category are ignored throughout.
 */

export interface CategoryIndex {
  /** The most common category for `note`, or `undefined` if no past transaction has it. */
  suggest(note: string, amount?: number): string | undefined;
}

/** Amounts compare in whole cents so `12.10` and `12.1` match and float noise does not. */
export function amountKey(amount: number): number {
  return Math.round(amount * 100);
}

export function noteKey(note: string): string {
  return note.trim().toLowerCase();
}

interface Tally {
  count: number;
  /** Latest date (ISO, so string order is date order) the category was used on for this note. */
  latest: string;
}

/**
 * Ties go to the category used most recently, then to the one whose name sorts first, so the
 * answer never depends on the order of `past`.
 */
export function buildCategoryIndex(
  past: readonly Pick<Transaction, 'note' | 'category' | 'date'>[],
  /** The account being imported into; its amounts drive the amount fallback. */
  accountPast: readonly Pick<Transaction, 'amount' | 'category'>[] = []
): CategoryIndex {
  const byAmount = new Map<number, Set<string>>();
  for (const { amount, category } of accountPast) {
    const name = category.trim();
    if (!name) continue;
    const key = amountKey(amount);
    const names = byAmount.get(key) ?? new Set<string>();
    names.add(name);
    byAmount.set(key, names);
  }

  const byNote = new Map<string, Map<string, Tally>>();
  for (const { note, category, date } of past) {
    const name = category.trim();
    const key = noteKey(note);
    if (!name || !key) continue;
    const tallies = byNote.get(key) ?? new Map<string, Tally>();
    const tally = tallies.get(name) ?? { count: 0, latest: '' };
    tally.count++;
    if (date > tally.latest) tally.latest = date;
    tallies.set(name, tally);
    byNote.set(key, tallies);
  }

  const best = new Map<string, string>();
  for (const [key, tallies] of byNote) {
    const ranked = [...tallies].sort(
      ([an, a], [bn, b]) =>
        b.count - a.count || b.latest.localeCompare(a.latest) || an.localeCompare(bn)
    );
    best.set(key, ranked[0]![0]);
  }
  return {
    suggest(note, amount) {
      const byNote = best.get(noteKey(note));
      if (byNote !== undefined || amount === undefined) return byNote;
      const names = byAmount.get(amountKey(amount));
      return names?.size === 1 ? [...names][0] : undefined;
    },
  };
}
