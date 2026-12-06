import { describe, expect, it } from 'vitest';
import { COLUMN_ALIGN, COLUMN_ORDER, EDIT_ORDER, GRID_TEMPLATE, neighbourColumn } from './columns';

describe('transaction columns', () => {
  it('leads with total and puts amount before category', () => {
    expect(COLUMN_ORDER).toEqual(['total', 'date', 'note', 'amount', 'category']);
  });

  it('leaves the computed total out of the editable order', () => {
    expect(EDIT_ORDER).toEqual(['date', 'note', 'amount', 'category']);
  });

  it('has one grid track per column plus the menu', () => {
    expect(GRID_TEMPLATE.split(/ (?![^(]*\))/)).toHaveLength(COLUMN_ORDER.length + 1);
  });

  it('right-aligns exactly the money columns', () => {
    expect(COLUMN_ORDER.filter((c) => COLUMN_ALIGN[c] === 'right')).toEqual(['total', 'amount']);
  });

  it('finds neighbours and stops at the ends', () => {
    expect(neighbourColumn('note', 1)).toBe('amount');
    expect(neighbourColumn('amount', 1)).toBe('category');
    expect(neighbourColumn('category', 1)).toBeUndefined();
    expect(neighbourColumn('date', -1)).toBeUndefined();
  });
});
