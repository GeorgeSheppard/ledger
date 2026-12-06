import { describe, expect, it } from 'vitest';
import { buildCategoryIndex } from './suggest';

const tx = (note: string, category: string, date = '2026-01-01') => ({ note, category, date });

describe('buildCategoryIndex', () => {
  it('picks the most common category for a note', () => {
    const index = buildCategoryIndex([
      tx('Tesco', 'Groceries'),
      tx('Tesco', 'Groceries'),
      tx('Tesco', 'Household'),
    ]);
    expect(index.suggest('Tesco')).toBe('Groceries');
  });

  it('matches on the trimmed note, ignoring case', () => {
    const index = buildCategoryIndex([tx('  TESCO ', 'Groceries')]);
    expect(index.suggest('tesco')).toBe('Groceries');
    expect(index.suggest(' Tesco  ')).toBe('Groceries');
  });

  it('needs an exact match', () => {
    const index = buildCategoryIndex([tx('Tesco', 'Groceries')]);
    expect(index.suggest('Tesco Express')).toBeUndefined();
    expect(index.suggest('')).toBeUndefined();
  });

  it('ignores uncategorised rows when counting', () => {
    const index = buildCategoryIndex([
      tx('Shop', ''),
      tx('Shop', '  '),
      tx('Shop', ''),
      tx('Shop', 'Clothes'),
    ]);
    expect(index.suggest('Shop')).toBe('Clothes');
    expect(buildCategoryIndex([tx('Shop', '')]).suggest('Shop')).toBeUndefined();
  });

  it('breaks ties by the most recent use, whatever the order', () => {
    const rows = [tx('Cafe', 'Eating out', '2026-03-01'), tx('Cafe', 'Work', '2026-05-01')];
    expect(buildCategoryIndex(rows).suggest('Cafe')).toBe('Work');
    expect(buildCategoryIndex([...rows].reverse()).suggest('Cafe')).toBe('Work');
  });

  it('breaks a remaining tie by name', () => {
    const rows = [tx('X', 'B'), tx('X', 'A')];
    expect(buildCategoryIndex(rows).suggest('X')).toBe('A');
  });
});

describe('buildCategoryIndex amount fallback', () => {
  const bill = (amount: number, category: string) => ({ amount, category });

  it('suggests the category of a unique amount when the note is unknown', () => {
    const index = buildCategoryIndex([], [bill(-83.17, 'Energy'), bill(-12.99, 'Streaming')]);
    expect(index.suggest('DD REF 99812', -83.17)).toBe('Energy');
  });

  it('matches to the cent, sign included', () => {
    const index = buildCategoryIndex([], [bill(-12.1, 'Water')]);
    expect(index.suggest('x', -12.1)).toBe('Water');
    expect(index.suggest('x', -12.11)).toBeUndefined();
    expect(index.suggest('x', 12.1)).toBeUndefined();
  });

  it('agrees when the same amount repeats with one category', () => {
    const index = buildCategoryIndex([], [bill(-40, 'Gym'), bill(-40, 'Gym')]);
    expect(index.suggest('x', -40)).toBe('Gym');
  });

  it('gives no guess when an amount maps to several categories', () => {
    const index = buildCategoryIndex([], [bill(-40, 'Gym'), bill(-40, 'Gym'), bill(-40, 'Fuel')]);
    expect(index.suggest('x', -40)).toBeUndefined();
  });

  it('ignores uncategorised history', () => {
    const index = buildCategoryIndex([], [bill(-40, ''), bill(-40, 'Gym')]);
    expect(index.suggest('x', -40)).toBe('Gym');
  });

  it('prefers a note match over the amount', () => {
    const index = buildCategoryIndex(
      [{ note: 'Gym Ltd', category: 'Fitness', date: '2026-01-01' }],
      [bill(-40, 'Fuel')]
    );
    expect(index.suggest('gym ltd', -40)).toBe('Fitness');
  });

  it('does nothing without an amount', () => {
    expect(buildCategoryIndex([], [bill(-40, 'Gym')]).suggest('x')).toBeUndefined();
  });
});
