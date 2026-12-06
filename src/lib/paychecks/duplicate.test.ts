import { describe, expect, it } from 'vitest';
import { duplicatePaycheck, nextFreeDate } from './duplicate';
import type { Paycheck, PaycheckList } from './paychecks';

const slip = (id: string, date: string, over: Partial<Paycheck> = {}): Paycheck => ({
  id,
  date,
  taxCode: '1257L',
  income: [{ id: 'l1', name: 'Salary', amount: 3000 }],
  benefits: [{ id: 'l1', name: 'Health insurance', amount: 40 }],
  deductions: [{ id: 'l1', name: 'Income tax', amount: 500 }],
  ...over,
});
const list = (...paychecks: Paycheck[]): PaycheckList => ({ paychecks });

describe('duplicatePaycheck', () => {
  it('copies every field and line a month later under a new id', () => {
    const source = slip('p1', '2026-01-25');
    const copy = duplicatePaycheck(list(source), source);
    expect(copy).toEqual({ ...source, id: 'p2', date: '2026-02-25' });
  });

  it('does not share lines with the source', () => {
    const source = slip('p1', '2026-01-25');
    const copy = duplicatePaycheck(list(source), source);
    copy.income[0]!.amount = 1;
    expect(source.income[0]!.amount).toBe(3000);
  });

  it('clamps like transaction duplicates at the end of a month', () => {
    const source = slip('p1', '2026-01-31');
    expect(duplicatePaycheck(list(source), source).date).toBe('2026-02-28');
  });

  it('moves to the next free day when the date is taken', () => {
    const source = slip('p1', '2026-01-25');
    const l = list(source, slip('p2', '2026-02-25'), slip('p3', '2026-02-26'));
    const copy = duplicatePaycheck(l, source);
    expect(copy.date).toBe('2026-02-27');
    expect(copy.id).toBe('p4');
  });

  it('omits the tax code when the source has none', () => {
    const source = slip('p1', '2026-01-25');
    delete source.taxCode;
    expect('taxCode' in duplicatePaycheck(list(source), source)).toBe(false);
  });
});

describe('nextFreeDate', () => {
  it('rolls over month ends', () => {
    expect(nextFreeDate(list(slip('p1', '2026-01-31')), '2026-01-31')).toBe('2026-02-01');
  });
});
