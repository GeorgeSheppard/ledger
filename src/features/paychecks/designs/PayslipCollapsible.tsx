import { useState } from 'react';
import {
  grossPay,
  netPay,
  totalBenefits,
  totalDeductions,
  totalIncome,
} from '../../../lib/paychecks/paychecks';
import { Amount, PayslipFrame, PayslipTitle, Section, type PayslipDesignProps } from './parts';

/**
 * Option C: one summary row (date, gross, deductions, take-home) that opens into the stacked
 * breakdown. The chevron toggles; clicking anywhere else on the row still edits.
 */
export function PayslipCollapsible({
  defaultOpen = false,
  ...props
}: PayslipDesignProps & { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const p = props.paycheck;
  return (
    <PayslipFrame {...props} className="px-4 py-3">
      <div className="grid grid-cols-[auto_1fr_auto_auto_auto] items-baseline gap-x-5 text-sm">
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? 'Hide lines' : 'Show lines'}
          className="-ml-1 w-5 cursor-pointer text-muted"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
        >
          {open ? '▾' : '▸'}
        </button>
        <PayslipTitle paycheck={p} />
        <span className="text-muted">
          Gross <Amount value={grossPay(p)} className="ml-1 text-fg" />
        </span>
        <span className="text-muted">
          Deductions <Amount value={totalDeductions(p)} className="ml-1 text-fg" />
        </span>
        <span className="text-muted">
          Take-home <Amount value={netPay(p)} className="ml-1 font-semibold text-fg" />
        </span>
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-2 pl-6">
          <Section title="Income" total={totalIncome(p)} lines={p.income} />
          <Section title="Benefits in kind" total={totalBenefits(p)} lines={p.benefits} />
          <Section title="Deductions" total={totalDeductions(p)} lines={p.deductions} />
        </div>
      )}
    </PayslipFrame>
  );
}
