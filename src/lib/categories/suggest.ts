import type { Transaction } from '../domain/types';
import { noteTokens, tokenSimilarity } from './noteSimilarity';
import * as C from './suggestConfig';

/**
 * Guesses the category of a transaction from past ones. The amount leads, the note backs it up.
 *
 * 1. Amount candidates: categorised past transactions with the exact amount (cents, sign included)
 *    in the target account (weight WEIGHT_EXACT_AMOUNT), near amounts in that account
 *    (WEIGHT_NEAR_AMOUNT), and the exact amount in other accounts (WEIGHT_OTHER_ACCOUNT). Each is
 *    scaled by recency (half-life RECENCY_HALF_LIFE_DAYS, floor RECENCY_FLOOR), measured against
 *    the newest transaction known, so results never depend on today's date.
 * 2. If one category holds at least DOMINANT_SHARE of the candidate weight it wins.
 * 3. Otherwise candidates are re-weighted by how similar their note is (word overlap, ignoring
 *    case, punctuation and anything with digits) and the winner must then dominate. If it still
 *    does not, confidence is cut by AMBIGUOUS_PENALTY.
 * 4. With no amount, or no amount evidence strong enough, fall back to notes alone across all
 *    accounts: notes with similarity >= NOTE_MIN_SIMILARITY vote, weighted by similarity and recency.
 *
 * confidence = share of the winning category * evidence (total weight / (weight + EVIDENCE_HALF)),
 * with the penalties above. >= SUGGEST_MIN_CONFIDENCE may be shown as "suggested"; >=
 * AUTOFILL_MIN_CONFIDENCE may be filled in automatically. Uncategorised rows are ignored.
 * The index is built once; a query touches only the matching amounts and notes.
 */

export interface Suggestion {
  category: string;
  confidence: number;
}

export interface CategoryIndex {
  /** Best guess at or above `minConfidence` (default: show-as-suggested), else `undefined`. */
  suggest(note: string, amount?: number, minConfidence?: number): string | undefined;
  /** The best guess with its confidence, however weak. */
  rank(note: string, amount?: number): Suggestion | undefined;
}

export function amountKey(amount: number): number {
  return Math.round(amount * 100);
}

export function noteKey(note: string): string {
  return note.trim().toLowerCase();
}

type PastRow = Pick<Transaction, 'note' | 'category'> & { date?: string; amount?: number };

interface Entry {
  cents: number;
  category: string;
  tokens: string[];
  recency: number;
}

interface NoteGroup {
  tokens: string[];
  /** Recency-weighted votes per category. */
  votes: Map<string, number>;
}

const DAY_MS = 86_400_000;
const dayOf = (date: string | undefined): number | undefined => {
  if (!date) return undefined;
  const ms = Date.parse(date);
  return Number.isNaN(ms) ? undefined : ms / DAY_MS;
};

/** Highest score first; ties go to the lower category name so input order never matters. */
function rankScores(scores: Map<string, number>): [string, number][] {
  return [...scores].sort(([an, a], [bn, b]) => b - a || an.localeCompare(bn));
}

function verdict(scores: Map<string, number>, penalty = 1): Suggestion | undefined {
  const ranked = rankScores(scores);
  if (!ranked.length) return undefined;
  const total = ranked.reduce((s, [, v]) => s + v, 0);
  if (total <= 0) return undefined;
  const [category, top] = ranked[0]!;
  const evidence = total / (total + C.EVIDENCE_HALF);
  return { category, confidence: (top / total) * evidence * penalty };
}

export function buildCategoryIndex(
  past: readonly PastRow[],
  /** The account being worked in; its amounts count fully, other accounts' only partly. */
  accountPast: readonly PastRow[] = []
): CategoryIndex {
  let newest = -Infinity;
  for (const r of [...past, ...accountPast]) newest = Math.max(newest, dayOf(r.date) ?? -Infinity);
  const recencyOf = (date: string | undefined) => {
    const day = dayOf(date);
    if (day === undefined || newest === -Infinity) return 1;
    return Math.max(C.RECENCY_FLOOR, 0.5 ** ((newest - day) / C.RECENCY_HALF_LIFE_DAYS));
  };

  const toEntry = (r: PastRow): Entry | undefined => {
    const category = r.category.trim();
    if (!category || r.amount === undefined) return undefined;
    return {
      cents: amountKey(r.amount),
      category,
      tokens: noteTokens(r.note),
      recency: recencyOf(r.date),
    };
  };

  // With no account given (mixed list) everything is "this account"; with one, `past` is the
  // other-accounts tier and only its exact amounts count.
  const hasAccount = accountPast.length > 0;
  const primary = (hasAccount ? accountPast : past).map(toEntry).filter((e): e is Entry => !!e);
  const others = hasAccount ? past.map(toEntry).filter((e): e is Entry => !!e) : [];

  const exact = new Map<number, Entry[]>();
  for (const e of primary) (exact.get(e.cents) ?? exact.set(e.cents, []).get(e.cents)!).push(e);
  const otherExact = new Map<number, Entry[]>();
  for (const e of others)
    (otherExact.get(e.cents) ?? otherExact.set(e.cents, []).get(e.cents)!).push(e);
  const sortedPrimary = [...primary].sort((a, b) => a.cents - b.cents);

  // Notes grouped by their word set, with an inverted index so a query only meets related notes.
  const groups = new Map<string, NoteGroup>();
  for (const r of past) {
    const category = r.category.trim();
    const tokens = noteTokens(r.note);
    if (!category || !tokens.length) continue;
    const key = tokens.slice().sort().join(' ');
    const group = groups.get(key) ?? { tokens, votes: new Map() };
    group.votes.set(category, (group.votes.get(category) ?? 0) + recencyOf(r.date));
    groups.set(key, group);
  }
  const postings = new Map<string, NoteGroup[]>();
  for (const g of groups.values())
    for (const t of g.tokens) (postings.get(t) ?? postings.set(t, []).get(t)!).push(g);

  /** First index in `sortedPrimary` with cents >= target. */
  const lowerBound = (target: number) => {
    let lo = 0;
    let hi = sortedPrimary.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sortedPrimary[mid]!.cents < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const fromAmount = (tokens: string[], cents: number): Suggestion | undefined => {
    const weighted: { e: Entry; w: number }[] = [];
    const add = (list: Entry[] | undefined, base: number) => {
      for (const e of list ?? []) weighted.push({ e, w: base * e.recency });
    };
    add(exact.get(cents), C.WEIGHT_EXACT_AMOUNT);
    add(otherExact.get(cents), C.WEIGHT_OTHER_ACCOUNT);
    const tolerance = Math.max(C.NEAR_ABS_CENTS, Math.abs(cents) * C.NEAR_REL);
    for (let i = lowerBound(Math.ceil(cents - tolerance)); i < sortedPrimary.length; i++) {
      const e = sortedPrimary[i]!;
      if (e.cents > cents + tolerance) break;
      if (e.cents !== cents) weighted.push({ e, w: C.WEIGHT_NEAR_AMOUNT * e.recency });
    }
    if (!weighted.length) return undefined;

    const byCategory = new Map<string, number>();
    for (const { e, w } of weighted)
      byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + w);
    const direct = verdict(byCategory);
    const total = [...byCategory.values()].reduce((a, b) => a + b, 0);
    if (!direct) return undefined;
    const share = (byCategory.get(direct.category) ?? 0) / total;
    if (share >= C.DOMINANT_SHARE) return direct;

    // Split: let the notes choose among the amount candidates.
    const narrowed = new Map<string, number>();
    let bestSim = 0;
    for (const { e, w } of weighted) {
      const sim = tokenSimilarity(tokens, e.tokens);
      if (sim < C.NOTE_MIN_SIMILARITY) continue;
      bestSim = Math.max(bestSim, sim);
      narrowed.set(e.category, (narrowed.get(e.category) ?? 0) + w * sim);
    }
    const nTotal = [...narrowed.values()].reduce((a, b) => a + b, 0);
    if (nTotal === 0) return verdict(byCategory, C.AMBIGUOUS_PENALTY);
    const result = verdict(narrowed)!;
    const nShare = (narrowed.get(result.category) ?? 0) / nTotal;
    // Evidence comes from the whole candidate pool, not just the similarity-shrunk votes.
    const evidence = total / (total + C.EVIDENCE_HALF);
    const confidence = nShare * evidence * bestSim;
    return nShare >= C.DOMINANT_SHARE
      ? { category: result.category, confidence }
      : { category: result.category, confidence: confidence * C.AMBIGUOUS_PENALTY };
  };

  const fromNote = (tokens: string[]): Suggestion | undefined => {
    if (!tokens.length) return undefined;
    const seen = new Set<NoteGroup>();
    for (const t of tokens) for (const g of postings.get(t) ?? []) seen.add(g);
    const scores = new Map<string, number>();
    let bestSim = 0;
    for (const g of seen) {
      const sim = tokenSimilarity(tokens, g.tokens);
      if (sim < C.NOTE_MIN_SIMILARITY) continue;
      bestSim = Math.max(bestSim, sim);
      for (const [cat, v] of g.votes) scores.set(cat, (scores.get(cat) ?? 0) + v * sim);
    }
    const v = verdict(scores, C.NOTE_ONLY_DISCOUNT * bestSim);
    return v;
  };

  const rank = (note: string, amount?: number): Suggestion | undefined => {
    const tokens = noteTokens(note);
    const byAmount = amount === undefined ? undefined : fromAmount(tokens, amountKey(amount));
    if (byAmount && byAmount.confidence >= C.SUGGEST_MIN_CONFIDENCE) return byAmount;
    const byNote = fromNote(tokens);
    if (byNote && (!byAmount || byNote.confidence > byAmount.confidence)) return byNote;
    return byAmount;
  };

  return {
    rank,
    suggest(note, amount, minConfidence = C.SUGGEST_MIN_CONFIDENCE) {
      const found = rank(note, amount);
      return found && found.confidence >= minConfidence ? found.category : undefined;
    },
  };
}
