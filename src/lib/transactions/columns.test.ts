import { describe, expect, it } from 'vitest';
import { COLUMN_ORDER, EDIT_ORDER, GRID_TEMPLATE, neighbourColumn } from './columns';

describe('transaction columns', () => {
  it('puts amount and total before category', () => {
    expect(COLUMN_ORDER).toEqual(['date', 'note', 'amount', 'total', 'category']);
  });

  it('leaves the computed total out of the editable order', () => {
    expect(EDIT_ORDER).toEqual(['date', 'note', 'amount', 'category']);
  });

  it('has one grid track per column plus the menu', () => {
    expect(GRID_TEMPLATE.split(/ (?![^(]*\))/)).toHaveLength(COLUMN_ORDER.length + 1);
  });

  it('finds neighbours and stops at the ends', () => {
    expect(neighbourColumn('note', 1)).toBe('amount');
    expect(neighbourColumn('amount', 1)).toBe('category');
    expect(neighbourColumn('category', 1)).toBeUndefined();
    expect(neighbourColumn('date', -1)).toBeUndefined();
  });
});
