import type { Paycheck } from '../../../lib/paychecks/paychecks';

/** Invented payslips for the design stories: two income lines, one benefit in kind, four deductions. */
function slip(id: string, date: string, salary: number, allowance: number, tax: number): Paycheck {
  return {
    id,
    date,
    taxCode: '1257L',
    income: [
      { id: 'l1', name: 'Salary', amount: salary },
      { id: 'l2', name: 'On-call allowance', amount: allowance },
    ],
    benefits: [{ id: 'l3', name: 'Private health cover', amount: 62.4 }],
    deductions: [
      { id: 'l4', name: 'Income tax', amount: tax },
      { id: 'l5', name: 'National insurance', amount: Math.round(tax * 0.42 * 100) / 100 },
      { id: 'l6', name: 'Workplace pension', amount: Math.round(salary * 0.05 * 100) / 100 },
      { id: 'l7', name: 'Student loan', amount: 148 },
    ],
  } as Paycheck;
}

export const FAKE_PAYSLIPS: Paycheck[] = [
  slip('p4', '2026-11-28', 3650, 180, 612.4),
  slip('p3', '2026-10-28', 3650, 120, 598.4),
  slip('p2', '2026-09-28', 3650, 0, 574.4),
  slip('p1', '2026-08-28', 3500, 240, 566.8),
];
