import {
  grossPay,
  netPay,
  totalBenefits,
  totalDeductions,
  totalIncome,
  type PayLine,
  type Paycheck,
} from './paychecks';

/** One category of a payslip with its subtotal: the heading and the lines listed under it. */
export interface BreakdownSection {
  kind: 'income' | 'benefits' | 'deductions';
  title: string;
  total: number;
  lines: PayLine[];
}

export interface PaycheckBreakdown {
  /** Only the categories that have lines, in payslip order. */
  sections: BreakdownSection[];
  gross: number;
  takeHome: number;
}

/** What the paycheck card lists: each category with its subtotal and lines, then gross and take-home. */
export function paycheckBreakdown(paycheck: Paycheck): PaycheckBreakdown {
  const all: BreakdownSection[] = [
    { kind: 'income', title: 'Income', total: totalIncome(paycheck), lines: paycheck.income },
    {
      kind: 'benefits',
      title: 'Benefits in kind',
      total: totalBenefits(paycheck),
      lines: paycheck.benefits,
    },
    {
      kind: 'deductions',
      title: 'Deductions',
      total: totalDeductions(paycheck),
      lines: paycheck.deductions,
    },
  ];
  return {
    sections: all.filter((s) => s.lines.length > 0),
    gross: grossPay(paycheck),
    takeHome: netPay(paycheck),
  };
}
