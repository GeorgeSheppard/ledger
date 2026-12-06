import { describe, expect, it } from 'vitest';
import { applyAutofill, freshAutofill, type Suggest } from './autofill';
import type { TransactionDraft } from './draft';

const blank: TransactionDraft = { date: '2026-01-05', category: '', amount: '', note: '' };
const suggest: Suggest = (note, amount) =>
  note === 'Corner Cafe' && amount === -4.5
    ? 'Eating out'
    : amount === -50
      ? 'Groceries'
      : undefined;

describe('applyAutofill', () => {
  it('fills a blank category once the amount is entered', () => {
    const next = { ...blank, note: 'Corner Cafe', amount: '-4.50' };
    const r = applyAutofill({ ...blank, note: 'Corner Cafe' }, next, freshAutofill, suggest);
    expect(r.draft.category).toBe('Eating out');
    expect(r.state.suggested).toBe('Eating out');
  });

  it('does nothing before an amount is entered', () => {
    const r = applyAutofill(blank, { ...blank, note: 'Corner Cafe' }, freshAutofill, suggest);
    expect(r.draft.category).toBe('');
  });

  it('never overwrites a category the user chose', () => {
    const chosen = applyAutofill(blank, { ...blank, category: 'Fun' }, freshAutofill, suggest);
    expect(chosen.state.touched).toBe(true);
    const r = applyAutofill(
      chosen.draft,
      { ...chosen.draft, amount: '-50' },
      chosen.state,
      suggest
    );
    expect(r.draft.category).toBe('Fun');
  });

  it('keeps a user choice even if they cleared it', () => {
    const cleared = applyAutofill({ ...blank, category: 'Fun' }, blank, freshAutofill, suggest);
    const r = applyAutofill(cleared.draft, { ...blank, amount: '-50' }, cleared.state, suggest);
    expect(r.draft.category).toBe('');
  });

  it('does not overwrite an existing transaction category', () => {
    const existing = { ...blank, category: 'Fun', amount: '-9' };
    const r = applyAutofill(existing, { ...existing, amount: '-50' }, freshAutofill, suggest);
    expect(r.draft.category).toBe('Fun');
  });

  it('updates its own suggestion as the amount changes, and clears it when none applies', () => {
    const first = applyAutofill(blank, { ...blank, amount: '-50' }, freshAutofill, suggest);
    expect(first.draft.category).toBe('Groceries');
    const second = applyAutofill(
      first.draft,
      { ...first.draft, amount: '-51' },
      first.state,
      suggest
    );
    expect(second.draft.category).toBe('');
    expect(second.state.suggested).toBeNull();
  });
});
