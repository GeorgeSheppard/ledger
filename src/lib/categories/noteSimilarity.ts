/**
 * Fuzzy comparison of transaction notes. Notes from a bank change month to month in their
 * reference parts ("DD SKYLINE BROADBAND 0412"), so we compare only the words: lower-cased,
 * punctuation removed, and any token containing a digit (dates, reference numbers) dropped.
 */

export function noteTokens(note: string): string[] {
  const seen = new Set<string>();
  for (const raw of note.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 2 || /\p{N}/u.test(raw)) continue;
    seen.add(raw);
  }
  return [...seen];
}

/** Dice coefficient of two token lists: 1 identical word sets, 0 nothing in common. */
export function tokenSimilarity(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const set = new Set(b);
  let shared = 0;
  for (const t of a) if (set.has(t)) shared++;
  return (2 * shared) / (a.length + b.length);
}
