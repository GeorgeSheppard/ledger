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

describe('buildCategoryIndex with amounts', () => {
  const bill = (note: string, amount: number, category: string) => ({ note, amount, category });
  const noteOf = (rows: ReturnType<typeof bill>[]) =>
    rows.map((r) => ({ note: r.note, category: r.category, date: '2026-01-01' }));

  // One note ("DD NORTHWIND") covers several bills with different amounts.
  const rows = [
    bill('DD NORTHWIND', -83.17, 'Energy'),
    bill('DD NORTHWIND', -83.17, 'Energy'),
    bill('DD NORTHWIND', -31.5, 'Internet'),
    bill('DD NORTHWIND', -12.1, 'Water'),
  ];
  const index = buildCategoryIndex(noteOf(rows), rows);

  it('narrows a shared note by the exact amount', () => {
    expect(index.suggest('dd northwind', -83.17)).toBe('Energy');
    expect(index.suggest('DD NORTHWIND', -31.5)).toBe('Internet');
    expect(index.suggest('DD NORTHWIND', -12.1)).toBe('Water');
  });

  it('matches to the cent, sign included', () => {
    expect(index.suggest('DD NORTHWIND', -31.51)).not.toBe('Internet');
    expect(index.suggest('DD NORTHWIND', 31.5)).not.toBe('Internet');
  });

  it('uses the clear most common category for the same note and amount', () => {
    const r = [bill('Shop', -5, 'A'), bill('Shop', -5, 'A'), bill('Shop', -5, 'B')];
    expect(buildCategoryIndex(noteOf(r), r).suggest('Shop', -5)).toBe('A');
  });

  it('falls back to the modal note when note+amount is tied and the amount is ambiguous', () => {
    const r = [bill('Shop', -5, 'A'), bill('Shop', -5, 'B')];
    // Tied for this note, and the amount itself maps to two categories: modal note (tie rules).
    expect(buildCategoryIndex(noteOf(r), r).suggest('Shop', -5)).toBe('A');
  });

  it('uses an unambiguous note even when the amount is new', () => {
    const r = [bill('Gym', -40, 'Fitness')];
    expect(buildCategoryIndex(noteOf(r), r).suggest('Gym', -45)).toBe('Fitness');
  });

  it('uses a unique amount when the note is unseen, in the target account only', () => {
    const r = [bill('DD A 1', -83.17, 'Energy')];
    expect(buildCategoryIndex([], r).suggest('DD A 2', -83.17)).toBe('Energy');
    expect(buildCategoryIndex(noteOf(r), []).suggest('DD A 2', -83.17)).toBeUndefined();
  });

  it('prefers a unique amount over a shared note whose amount was not seen with it', () => {
    const r = [
      bill('Card', -10, 'Fun'),
      bill('Card', -20, 'Food'),
      bill('Other', -99, 'Insurance'),
    ];
    expect(buildCategoryIndex(noteOf(r), r).suggest('Card', -99)).toBe('Insurance');
  });

  it('gives no amount guess when the amount maps to several categories and the note is unseen', () => {
    const r = [bill('A', -40, 'Gym'), bill('B', -40, 'Fuel')];
    expect(buildCategoryIndex([], r).suggest('C', -40)).toBeUndefined();
  });

  it('ignores uncategorised history and does nothing for an unseen note without an amount', () => {
    const r = [bill('A', -40, ''), bill('B', -40, 'Gym')];
    expect(buildCategoryIndex([], r).suggest('C', -40)).toBe('Gym');
    expect(buildCategoryIndex([], r).suggest('C')).toBeUndefined();
  });
});
