import {
  grossPay,
  netPay,
  totalBenefits,
  totalDeductions,
  totalIncome,
} from '../../../lib/paychecks/paychecks';
import { Amount, PayslipFrame, PayslipTitle, Section, type PayslipDesignProps } from './parts';

/** Option B: what you were paid on the left, what came off on the right, totals along the bottom. Wide and short. */
export function PayslipColumns(props: PayslipDesignProps) {
  const p = props.paycheck;
  return (
    <PayslipFrame {...props} className="p-4">
      <div className="mb-3">
        <PayslipTitle paycheck={p} />
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Section title="Income" total={totalIncome(p)} lines={p.income} />
          <Section title="Benefits in kind" total={totalBenefits(p)} lines={p.benefits} />
        </div>
        <Section title="Deductions" total={totalDeductions(p)} lines={p.deductions} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 border-t-2 border-rule pt-2 text-sm">
        {[
          ['Gross', grossPay(p)],
          ['Deductions', totalDeductions(p)],
          ['Take-home', netPay(p)],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">
              <Amount value={value as number} />
            </dd>
          </div>
        ))}
      </dl>
    </PayslipFrame>
  );
}
