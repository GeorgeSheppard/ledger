import { describe, expect, it } from 'vitest';
import { buildImportPlan } from './importPlan';
import { summarise, summaryText, isSkipped } from './skipped';
import { toTable } from './mapping';
import type { Transaction } from '../../../lib/domain/types';

const grid = [
  ['Account statement'],
  ['Date', 'Description', 'Amount'],
  ['2026-03-01', 'Coffee', '-3.50'],
  ['2026-03-02', 'Rent', '-900.00'],
  ['someday', 'Oops', '-1.00'],
];
const mapping = {
  date: 0,
  note: 1,
  amount: 2,
  debit: null,
  credit: null,
  category: null,
  invertAmounts: false,
  dateFormat: 'ymd' as const,
};
const existing: Transaction[] = [
  {
    id: 'a1',
    accountId: 1,
    row: 2,
    date: '2026-03-01',
    note: 'x',
    amount: -3.5,
    category: '',
    total: 0,
  },
];

describe('skipped rows', () => {
  const table = toTable(grid, true);
  const plan = buildImportPlan(table, mapping, existing, []);

  it('gives every skipped row a reason', () => {
    expect(plan.rows.map((r) => [r.line, r.skip?.kind])).toEqual([
      [1, 'left-out'],
      [3, 'duplicate'],
      [4, undefined],
      [5, 'unreadable'],
    ]);
    expect(plan.rows.filter(isSkipped)).toHaveLength(3);
    expect(plan.rows[0]!.skip!.label).toMatch(/above the table/i);
    expect(plan.rows[3]!.skip!.label).toMatch(/not a date/);
  });

  it('summarises what is imported and what is not', () => {
    const summary = summarise(plan);
    expect(summary).toMatchObject({ importing: 1, skipping: 3 });
    expect(summaryText(summary)).toBe(
      "Importing 1 · Skipping 3 (1 already in account, 1 can't be read, 1 not a transaction)"
    );
  });

  it('stays short when nothing is skipped', () => {
    const clean = buildImportPlan(toTable(grid.slice(1, 4), true), mapping, [], []);
    expect(summaryText(summarise(clean))).toBe('Importing 2');
  });

  it('imports a duplicate anyway when its line is forced', () => {
    const forced = buildImportPlan(table, mapping, existing, [], undefined, {}, new Set([3]));
    expect(forced.rows.find((r) => r.line === 3)).toMatchObject({ status: 'new', skip: undefined });
    expect(forced.toAdd).toHaveLength(2);
  });
});
