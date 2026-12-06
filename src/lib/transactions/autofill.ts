import { parseAmount } from './amount';
import type { TransactionDraft } from './draft';

/**
 * Fills a blank category while a transaction is typed, from the same suggestion rules import uses.
 * It never overwrites a category the user chose: once they touch the category field it stays theirs.
 */
export interface AutofillState {
  /** The user has picked or cleared the category themselves. */
  touched: boolean;
  /** The category we filled in, while it is still the one showing. */
  suggested: string | null;
}

export const freshAutofill: AutofillState = { touched: false, suggested: null };

export type Suggest = (note: string, amount: number | undefined) => string | undefined;

export function applyAutofill(
  prev: TransactionDraft,
  next: TransactionDraft,
  state: AutofillState,
  suggest: Suggest
): { draft: TransactionDraft; state: AutofillState } {
  if (next.category !== prev.category) {
    return { draft: next, state: { touched: true, suggested: null } };
  }
  const changed = next.note !== prev.note || next.amount !== prev.amount;
  const replaceable = next.category === '' || next.category === state.suggested;
  if (!changed || state.touched || !replaceable) return { draft: next, state };
  // Only guess once there is an amount to go on.
  const amount = parseAmount(next.amount);
  if (amount === null) return { draft: next, state };
  const found = suggest(next.note, amount) ?? null;
  if (found === (next.category || null)) return { draft: next, state };
  return {
    draft: { ...next, category: found ?? '' },
    state: { touched: false, suggested: found },
  };
}
