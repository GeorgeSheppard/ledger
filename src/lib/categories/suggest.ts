import type { Transaction } from '../domain/types';

/**
 * Guesses the category of a new transaction from past ones. Precedence, first hit wins:
 * 1. Note + amount: past transactions of the target account with the same note and the exact
 *    amount (to the cent, sign included). The clear most common category wins; a tie is no hit.
 * 2. Note only, when every past transaction with that note (any account) has one category.
 * 3. Amount only, when every categorised past transaction of the target account with that amount
 *    has one category.
 * 4. Note only, when the note has several categories nothing above could narrow: the most common
 *    wins, ties going to the most recent use, then the name.
 * Notes compare trimmed and case-insensitive. Uncategorised rows are ignored throughout.
 */

export interface CategoryIndex {
  /** The suggested category for a note (and amount, when known), or `undefined` for no guess. */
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
  accountPast: readonly Pick<Transaction, 'note' | 'amount' | 'category'>[] = []
): CategoryIndex {
  const byAmount = new Map<number, Set<string>>();
  const byNoteAmount = new Map<string, Map<string, number>>();
  for (const { note, amount, category } of accountPast) {
    const name = category.trim();
    if (!name) continue;
    const amountK = amountKey(amount);
    const names = byAmount.get(amountK) ?? new Set<string>();
    names.add(name);
    byAmount.set(amountK, names);
    const both = `${noteKey(note)}\u0000${amountK}`;
    const counts = byNoteAmount.get(both) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    byNoteAmount.set(both, counts);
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
  const unambiguous = new Set<string>();
  for (const [key, tallies] of byNote) {
    const ranked = [...tallies].sort(
      ([an, a], [bn, b]) =>
        b.count - a.count || b.latest.localeCompare(a.latest) || an.localeCompare(bn)
    );
    best.set(key, ranked[0]![0]);
    if (tallies.size === 1) unambiguous.add(key);
  }

  return {
    suggest(note, amount) {
      const key = noteKey(note);
      if (amount !== undefined && key) {
        const counts = byNoteAmount.get(`${key}\u0000${amountKey(amount)}`);
        if (counts) {
          const ranked = [...counts].sort(([, a], [, b]) => b - a);
          if (ranked.length === 1 || ranked[0]![1] > ranked[1]![1]) return ranked[0]![0];
        }
      }
      if (unambiguous.has(key)) return best.get(key);
      if (amount !== undefined) {
        const names = byAmount.get(amountKey(amount));
        if (names?.size === 1) return [...names][0];
      }
      return best.get(key);
    },
  };
}
