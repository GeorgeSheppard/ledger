import { describe, expect, it } from 'vitest';
import { paycheckBreakdown } from './breakdown';
import type { Paycheck } from './paychecks';

const slip = (over: Partial<Paycheck> = {}): Paycheck => ({
  id: 'p1',
  date: '2026-11-28',
  income: [
    { id: 'a', name: 'Salary', amount: 3000.1 },
    { id: 'b', name: 'Allowance', amount: 100.2 },
  ],
  benefits: [{ id: 'c', name: 'Health cover', amount: 50 }],
  deductions: [
    { id: 'd', name: 'Income tax', amount: 500 },
    { id: 'e', name: 'Pension', amount: 150.05 },
  ],
  ...over,
});

describe('paycheckBreakdown', () => {
  it('lists each category with its subtotal, in payslip order', () => {
    const { sections } = paycheckBreakdown(slip());
    expect(sections.map((s) => [s.kind, s.total])).toEqual([
      ['income', 3100.3],
      ['benefits', 50],
      ['deductions', 650.05],
    ]);
    expect(sections[0]!.lines.map((l) => l.name)).toEqual(['Salary', 'Allowance']);
  });

  it('counts benefits in gross but not in take-home', () => {
    const { gross, takeHome } = paycheckBreakdown(slip());
    expect(gross).toBe(3150.3);
    expect(takeHome).toBe(2450.25);
  });

  it('leaves out categories with no lines', () => {
    const { sections } = paycheckBreakdown(slip({ benefits: [] }));
    expect(sections.map((s) => s.kind)).toEqual(['income', 'deductions']);
  });
});
