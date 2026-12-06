import { describe, expect, it } from 'vitest';
import { buildCategoryIndex } from './suggest';
import { AUTOFILL_MIN_CONFIDENCE, SUGGEST_MIN_CONFIDENCE } from './suggestConfig';

const tx = (note: string, amount: number, category: string, date = '2026-06-01') => ({
  note,
  amount,
  category,
  date,
});

/** Fake bills whose note changes every month but whose amount is stable. */
const bills = [
  tx('DD SKYLINE BROADBAND 0112', -32.99, 'Internet', '2026-01-12'),
  tx('DD SKYLINE BROADBAND 0212', -32.99, 'Internet', '2026-02-12'),
  tx('DD SKYLINE BROADBAND 0312', -32.99, 'Internet', '2026-03-12'),
  tx('DD OAKFIELD ENERGY REF 88121', -75, 'Energy', '2026-03-14'),
  tx('Corner Cafe', -4.5, 'Eating out', '2026-03-20'),
];

describe('amount leads', () => {
  it('suggests from the amount when the note is new', () => {
    const index = buildCategoryIndex(bills, bills);
    expect(index.suggest('SKYLINE BB PAYMENT', -32.99)).toBe('Internet');
    expect(index.suggest('DD SKYLINE BROADBAND 0412', -32.99, AUTOFILL_MIN_CONFIDENCE)).toBe(
      'Internet'
    );
  });

  it('matches amounts to the cent and by sign', () => {
    const index = buildCategoryIndex(bills, bills);
    expect(index.suggest('anything', -32.989)).toBe('Internet');
    expect(index.rank('zzz', 32.99)?.confidence ?? 0).toBeLessThan(AUTOFILL_MIN_CONFIDENCE);
  });

  it('is more confident with more matching history', () => {
    const one = buildCategoryIndex([bills[0]!], [bills[0]!]).rank('x', -32.99)!;
    const three = buildCategoryIndex(bills, bills).rank('x', -32.99)!;
    expect(three.confidence).toBeGreaterThan(one.confidence);
  });

  it('uses a near amount as a weaker signal', () => {
    const index = buildCategoryIndex(bills, bills);
    const near = index.rank('new provider', -33.29)!;
    const exact = index.rank('new provider', -32.99)!;
    expect(near.category).toBe('Internet');
    expect(near.confidence).toBeLessThan(exact.confidence);
    expect(index.suggest('new provider', -40.99)).toBeUndefined();
  });

  it('uses the same amount in other accounts as weaker still', () => {
    const other = [tx('Gym monthly', -25, 'Fitness')];
    const index = buildCategoryIndex(other, [tx('Tesco', -9, 'Groceries')]);
    const found = index.rank('whatever', -25)!;
    expect(found.category).toBe('Fitness');
    const same = buildCategoryIndex([], other).rank('whatever', -25)!;
    expect(found.confidence).toBeLessThan(same.confidence);
  });
});

describe('note narrows a split amount', () => {
  const rows = [
    tx('Harbour Pizza', -12, 'Eating out', '2026-04-01'),
    tx('Harbour Pizza', -12, 'Eating out', '2026-05-01'),
    tx('Quickfit Parking', -12, 'Transport', '2026-04-05'),
    tx('Quickfit Parking', -12, 'Transport', '2026-05-05'),
  ];
  const index = buildCategoryIndex(rows, rows);

  it('picks by note similarity, ignoring case, digits and references', () => {
    expect(index.suggest('HARBOUR PIZZA 2905 REF 4411', -12, AUTOFILL_MIN_CONFIDENCE)).toBe(
      'Eating out'
    );
    expect(index.suggest('quickfit parking lot 3', -12, AUTOFILL_MIN_CONFIDENCE)).toBe('Transport');
  });

  it('does not auto-fill when the note cannot separate them', () => {
    expect(index.rank('Card payment', -12)?.confidence ?? 0).toBeLessThan(SUGGEST_MIN_CONFIDENCE);
    expect(index.suggest('Card payment', -12)).toBeUndefined();
  });
});

describe('recency', () => {
  it('lets a recent transaction beat an old one when tied', () => {
    const rows = [tx('a', -10, 'Old', '2024-01-01'), tx('a', -10, 'New', '2026-06-01')];
    const forward = buildCategoryIndex(rows, rows);
    const backward = buildCategoryIndex([...rows].reverse(), [...rows].reverse());
    expect(forward.suggest('b', -10, 0)).toBe('New');
    expect(backward.suggest('b', -10, 0)).toBe('New');
  });

  it('breaks exact ties by name whatever the order', () => {
    const rows = [tx('a', -1, 'Zed'), tx('a', -1, 'Alpha')];
    expect(buildCategoryIndex(rows, rows).suggest('b', -1, 0)).toBe('Alpha');
    expect(buildCategoryIndex([...rows].reverse(), [...rows].reverse()).suggest('b', -1, 0)).toBe(
      'Alpha'
    );
  });
});

describe('note fallback', () => {
  const index = buildCategoryIndex(bills, bills);

  it('matches fuzzy notes across accounts when no amount helps', () => {
    const other = buildCategoryIndex(bills, []);
    expect(other.suggest('DD SKYLINE BROADBAND 0412', -99)).toBe('Internet');
    expect(index.suggest('dd skyline broadband', -99)).toBe('Internet');
  });

  it('works with no amount at all', () => {
    expect(index.suggest('Skyline Broadband')).toBe('Internet');
    expect(index.suggest('corner cafe')).toBe('Eating out');
  });

  it('gives weak guesses a lower confidence than exact notes', () => {
    const weak = index.rank('Skyline Mobile Plan')!;
    const strong = index.rank('DD SKYLINE BROADBAND 0412')!;
    expect(strong.confidence).toBeGreaterThan(weak?.confidence ?? 0);
  });

  it('returns nothing for unrelated notes, empty notes and numbers only', () => {
    expect(index.suggest('Garden centre', -77)).toBeUndefined();
    expect(index.suggest('')).toBeUndefined();
    expect(index.suggest('0412 8812')).toBeUndefined();
  });

  it('ignores uncategorised rows', () => {
    const rows = [tx('Shop', -5, ''), tx('Shop', -5, '  ')];
    expect(buildCategoryIndex(rows, rows).suggest('Shop', -5)).toBeUndefined();
  });
});

describe('scale', () => {
  it('answers thousands of queries over thousands of rows quickly', () => {
    const rows = Array.from({ length: 5000 }, (_, i) =>
      tx(`Shop ${i % 200} ref ${i}`, -(i % 400) - 0.5, `Cat ${i % 7}`, '2026-01-01')
    );
    const start = performance.now();
    const index = buildCategoryIndex(rows, rows);
    for (let i = 0; i < 5000; i++) index.suggest(`Shop ${i % 200}`, -(i % 400) - 0.5);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
