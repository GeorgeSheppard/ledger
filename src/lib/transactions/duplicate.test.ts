import { describe, expect, it } from 'vitest';
import type { Transaction } from '../domain/types';
import { addMonths } from './dates';
import { duplicateBatches, duplicateLabel, rowsByAccount } from './duplicate';

const row = (id: string, accountId: number, date: string, note = 'Rent'): Transaction =>
  ({ id, accountId, row: 2, date, category: 'Bills', amount: -500, note, total: 0 }) as Transaction;

describe('addMonths', () => {
  it('keeps the day of the month', () => expect(addMonths('2026-10-17', 1)).toBe('2026-11-17'));
  it('rolls over the year', () => expect(addMonths('2026-12-05', 1)).toBe('2027-01-05'));
  it('clamps to the end of a shorter month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });
  it('goes backwards', () => expect(addMonths('2026-01-15', -2)).toBe('2025-11-15'));
});

describe('duplicateBatches', () => {
  it('moves each copy a month on and drops ids, rows and totals', () => {
    const [batch] = duplicateBatches([row('a', 1, '2026-11-01'), row('b', 1, '2026-11-30', 'Gym')]);
    expect(batch).toEqual({
      accountId: 1,
      inputs: [
        { date: '2026-12-01', category: 'Bills', amount: -500, note: 'Rent' },
        { date: '2026-12-30', category: 'Bills', amount: -500, note: 'Gym' },
      ],
    });
  });
  it('groups by account', () => {
    const batches = duplicateBatches([row('a', 1, '2026-11-01'), row('b', 2, '2026-11-02')]);
    expect(batches.map((b) => b.accountId)).toEqual([1, 2]);
  });
  it('labels the undo step', () => {
    expect(duplicateLabel(1)).toBe('Duplicate 1 transaction');
    expect(duplicateLabel(3)).toBe('Duplicate 3 transactions');
  });
});

describe('rowsByAccount', () => {
  it('groups row numbers by account', () => {
    const rows = [
      { ...row('a', 1, '2026-01-01'), row: 2 },
      { ...row('b', 2, '2026-01-01'), row: 3 },
      { ...row('c', 1, '2026-01-01'), row: 4 },
    ];
    expect([...rowsByAccount(rows)]).toEqual([
      [1, [2, 4]],
      [2, [3]],
    ]);
  });
});
