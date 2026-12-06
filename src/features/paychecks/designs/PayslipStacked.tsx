import {
  grossPay,
  netPay,
  totalBenefits,
  totalDeductions,
  totalIncome,
} from '../../../lib/paychecks/paychecks';
import { Amount, PayslipFrame, PayslipTitle, Section, type PayslipDesignProps } from './parts';

/** Option A: category headings with a subtotal, every line listed beneath. One column, easy to scan down. */
export function PayslipStacked(props: PayslipDesignProps) {
  const p = props.paycheck;
  return (
    <PayslipFrame {...props} className="p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <PayslipTitle paycheck={p} />
        <span className="text-sm text-muted">
          Take-home <Amount value={netPay(p)} className="ml-1 font-semibold text-fg" />
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <Section title="Income" total={totalIncome(p)} lines={p.income} />
        <Section title="Benefits in kind" total={totalBenefits(p)} lines={p.benefits} />
        <Section title="Deductions" total={totalDeductions(p)} lines={p.deductions} />
      </div>
      <div className="mt-2 flex justify-between border-t-2 border-rule pt-2 text-sm font-semibold">
        <span>
          Gross <Amount value={grossPay(p)} className="ml-1 font-normal" />
        </span>
        <span>
          Take-home <Amount value={netPay(p)} className="ml-1" />
        </span>
      </div>
    </PayslipFrame>
  );
}
