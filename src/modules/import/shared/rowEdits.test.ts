import { describe, expect, it } from 'vitest';
import { applyRowEdit, withFieldEdit, withoutFieldEdit } from './rowEdits';

const base = { date: '2026-03-06', amount: -20, note: 'Sainsburys', category: '' };

describe('applyRowEdit', () => {
  it('returns the row untouched with no edit', () => {
    expect(applyRowEdit(base, undefined)).toEqual({ input: base, errors: {} });
  });
  it('applies date, note and amount as typed, in money terms', () => {
    const { input, errors } = applyRowEdit(base, {
      date: ' 2026-04-01 ',
      note: ' Pret ',
      amount: '+12.5',
    });
    expect(input).toEqual({ date: '2026-04-01', note: 'Pret', amount: 12.5, category: '' });
    expect(errors).toEqual({});
  });
  it('keeps the file value and reports an error for unreadable edits', () => {
    const { input, errors } = applyRowEdit(base, { date: '2026-02-30', amount: 'abc' });
    expect(input.date).toBe('2026-03-06');
    expect(input.amount).toBe(-20);
    expect(Object.keys(errors)).toEqual(['date', 'amount']);
  });
  it('rejects a zero amount', () => {
    expect(applyRowEdit(base, { amount: '0' }).errors.amount).toMatch(/zero/);
  });
});

describe('withFieldEdit', () => {
  it('merges per line without mutating', () => {
    const a = withFieldEdit({}, 2, 'note', 'x');
    const b = withFieldEdit(a, 2, 'amount', '5');
    expect(a).toEqual({ 2: { note: 'x' } });
    expect(b).toEqual({ 2: { note: 'x', amount: '5' } });
  });
});

describe('withoutFieldEdit', () => {
  it('removes just that field', () => {
    const edits = { 2: { note: 'x', amount: '5' } };
    expect(withoutFieldEdit(edits, 2, 'note')).toEqual({ 2: { amount: '5' } });
    expect(withoutFieldEdit(edits, 3, 'note')).toBe(edits);
  });
});
