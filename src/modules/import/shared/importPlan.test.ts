import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../../lib/domain/types';
import { buildCategoryIndex } from '../../../lib/categories/suggest';
import { buildImportPlan, withNewCategories } from './importPlan';
import { guessMapping, toTable } from './mapping';
import { parseCsv } from '../../../lib/csv/parse';

describe('buildImportPlan', () => {
  const existing: Transaction[] = [
    {
      id: '1:2',
      accountId: 1,
      row: 2,
      date: '2026-03-05',
      category: 'Groceries',
      amount: -12.4,
      note: 'Tesco',
      total: -12.4,
    },
  ];
  const categories = [{ name: 'Groceries', color: '#000000' }];
  const table = toTable(
    parseCsv(
      [
        'Date,Description,Amount,Category',
        '07/03/2026,Pret,-4.20,Eating out',
        '06/03/2026,Sainsburys,-20.00,groceries',
        '05/03/2026,Tesco,-12.40,Groceries',
        'bad,Tesco,-1,',
      ].join('\n')
    )
  );

  it('splits rows into new, existing and invalid and sorts what to add', () => {
    const plan = buildImportPlan(table, guessMapping(table), existing, categories);
    expect(plan.problems).toEqual([]);
    expect(plan.rows.map((r) => r.status)).toEqual(['new', 'new', 'existing', 'invalid']);
    expect(plan.counts).toEqual({ new: 2, existing: 1, invalid: 1, 'left-out': 0 });
    expect(plan.toAdd).toEqual([
      { date: '2026-03-06', amount: -20, note: 'Sainsburys', category: 'Groceries' },
      { date: '2026-03-07', amount: -4.2, note: 'Pret', category: 'Eating out' },
    ]);
    expect(plan.newCategories).toEqual(['Eating out']);
  });

  it('inverts every incoming amount with invertAmounts, so the totals flip', () => {
    const mapping = guessMapping(table);
    const plain = buildImportPlan(table, mapping, existing, categories);
    const flipped = buildImportPlan(table, { ...mapping, invertAmounts: true }, [], categories);
    const sum = (rows: { amount: number }[]) => rows.reduce((n, r) => n + r.amount, 0);
    expect(plain.toAdd.map((r) => r.amount)).toEqual([-20, -4.2]);
    expect(flipped.toAdd.map((r) => r.amount)).toEqual([12.4, 20, 4.2]);
    expect(sum(flipped.toAdd)).toBeCloseTo(36.6);
    // The duplicate check compares the flipped amounts, so a flipped Tesco no longer matches.
    expect(flipped.counts.existing).toBe(0);
  });

  it('returns only the problems when the mapping is unusable', () => {
    const plan = buildImportPlan(table, { ...guessMapping(table), date: null }, existing, []);
    expect(plan.rows).toEqual([]);
    expect(plan.toAdd).toEqual([]);
    expect(plan.problems).toHaveLength(1);
  });

  it('appends new categories with colours', () => {
    const result = withNewCategories(categories, ['Eating out']);
    expect(result).toHaveLength(2);
    expect(result[1]?.name).toBe('Eating out');
    expect(result[1]?.color).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('buildImportPlan category suggestions', () => {
  const table = toTable(
    parseCsv(
      [
        'Date,Description,Amount,Category',
        '01/02/2026,Tesco,-5,',
        '02/02/2026,Mystery,-6,',
        '03/02/2026,Tesco,-7,Fun',
      ].join('\n')
    ),
    true
  );
  const mapping = guessMapping(table);
  const index = buildCategoryIndex([{ note: 'tesco ', category: 'Groceries', date: '2026-01-01' }]);
  const cats = [{ name: 'Groceries', color: '#000000' }];

  it('fills blank categories from past notes, leaves unseen ones blank, keeps the files own', () => {
    const plan = buildImportPlan(table, mapping, [], cats, index);
    expect(plan.rows.map((r) => [r.input?.category, r.categorySource])).toEqual([
      ['Groceries', 'suggested'],
      ['', 'none'],
      ['Fun', 'file'],
    ]);
  });

  it('lets an edit in the preview win over the guess', () => {
    const first = buildImportPlan(table, mapping, [], cats, index).rows[0]!;
    const plan = buildImportPlan(table, mapping, [], cats, index, {
      [first.line]: { category: '' },
    });
    expect(plan.rows[0]?.input?.category).toBe('');
    expect(plan.rows[0]?.categorySource).toBe('edited');
  });
});

describe('buildImportPlan amount suggestions (bills account)', () => {
  const table = toTable(
    parseCsv(
      [
        'Date,Description,Amount,Category',
        '01/03/2026,DD NORTHWIND,-83.17,',
        '02/03/2026,DD NORTHWIND,-31.50,',
        '03/03/2026,DD HILLTOP 0042,-9.99,',
        '04/03/2026,UNKNOWN THING,-1.23,',
      ].join('\n')
    ),
    true
  );
  const history = [
    { note: 'DD NORTHWIND', amount: -83.17, category: 'Energy' },
    { note: 'DD NORTHWIND', amount: -31.5, category: 'Internet' },
    { note: 'DD HILLTOP 0001', amount: -9.99, category: 'Streaming' },
  ];
  const index = buildCategoryIndex(
    history.map((h) => ({ ...h, date: '2026-01-01' })),
    history
  );

  it('splits one shared note by amount, and falls back to a unique amount', () => {
    const plan = buildImportPlan(table, guessMapping(table), [], [], index);
    expect(plan.rows.map((r) => [r.input?.category, r.categorySource])).toEqual([
      ['Energy', 'suggested'],
      ['Internet', 'suggested'],
      ['Streaming', 'suggested'],
      ['', 'none'],
    ]);
  });
});

describe('buildImportPlan row edits', () => {
  const table = toTable(
    parseCsv(
      ['Date,Description,Amount', '2026-03-06,Corner Shop,-20.00', '2026-03-07,Cafe,-4.20'].join(
        '\n'
      )
    )
  );
  const mapping = guessMapping(table);
  const existing = [
    { id: 1, date: '2026-03-09', amount: -20, note: 'Corner Shop', category: '' },
  ] as never;
  const first = buildImportPlan(table, mapping, [], []).rows[0]!.line;

  it('re-runs duplicate detection with the edited date and amount', () => {
    expect(buildImportPlan(table, mapping, existing, []).counts.existing).toBe(0);
    const plan = buildImportPlan(table, mapping, existing, [], undefined, {
      [first]: { date: '2026-03-09' },
    });
    expect(plan.rows[0]?.status).toBe('existing');
    expect(plan.toAdd).toHaveLength(1);
  });

  it('uses the edited note and amount for category suggestions', () => {
    const index = buildCategoryIndex([
      { note: 'Greengrocer', category: 'Groceries', date: '2026-01-01' },
    ]);
    const plan = buildImportPlan(table, mapping, [], [], index, {
      [first]: { note: 'greengrocer' },
    });
    expect(plan.rows[0]?.input?.category).toBe('Groceries');
  });

  it('blocks the import while an edit is unreadable', () => {
    const plan = buildImportPlan(table, mapping, [], [], undefined, {
      [first]: { amount: 'oops' },
    });
    expect(plan.editErrors).toBe(1);
    expect(plan.rows[0]?.errors?.amount).toBeDefined();
    expect(plan.toAdd).toHaveLength(1);
  });

  it('does not flip an edited amount when invert is on', () => {
    const plan = buildImportPlan(table, { ...mapping, invertAmounts: true }, [], [], undefined, {
      [first]: { amount: '-7' },
    });
    expect(plan.rows[0]?.input?.amount).toBe(-7);
    expect(plan.rows[1]?.input?.amount).toBe(4.2);
  });
});
