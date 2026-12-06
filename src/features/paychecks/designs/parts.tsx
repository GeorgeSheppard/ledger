import type { ReactNode } from 'react';
import { formatMoney } from '../../../modules/graphs/shared/format';
import { formatDay, yearOf } from '../../../lib/transactions/dates';
import type { Paycheck, PayLine } from '../../../lib/paychecks/paychecks';
import { cn } from '../../../ui/cn';

/** Pieces shared by the paycheck layout explorations. Nothing here is used by the app yet. */

export interface PayslipDesignProps {
  paycheck: Paycheck;
  selected?: boolean;
  /** Clicking the payslip edits it, as the current cards do. */
  onEdit?(): void;
}

export const payslipLabel = (p: Paycheck) => `${formatDay(p.date)} ${yearOf(p.date)}`;

export function Amount({ value, className }: { value: number; className?: string }) {
  return <span className={cn('text-right tabular-nums', className)}>{formatMoney(value)}</span>;
}

/** A category heading with its subtotal, then its lines (name left, amount right). */
export function Section({
  title,
  total,
  lines,
  indent = true,
}: {
  title: string;
  total: number;
  lines: PayLine[];
  indent?: boolean;
}) {
  if (lines.length === 0) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between border-b border-line pb-1 text-sm font-semibold">
        <h3>{title}</h3>
        <Amount value={total} />
      </div>
      <ul className="py-1 text-sm">
        {lines.map((l) => (
          <li key={l.id} className={cn('flex justify-between py-0.5', indent && 'pl-4')}>
            <span className="text-muted">{l.name}</span>
            <Amount value={l.amount} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The clickable, focusable frame every design shares, so click-to-edit works the same. */
export function PayslipFrame({
  paycheck,
  selected,
  onEdit,
  className,
  children,
}: PayslipDesignProps & { className?: string; children: ReactNode }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Edit paycheck from ${payslipLabel(paycheck)}`}
      aria-current={selected || undefined}
      onClick={onEdit}
      onKeyDown={(e) => e.key === 'Enter' && onEdit?.()}
      className={cn(
        'cursor-pointer rounded-md border-2 border-rule bg-surface outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        selected && 'outline-2 outline-offset-2 outline-accent',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PayslipTitle({ paycheck }: { paycheck: Paycheck }) {
  return (
    <h2 className="font-semibold">
      {payslipLabel(paycheck)}
      {paycheck.taxCode && (
        <span className="ml-2 text-xs font-normal text-muted">{paycheck.taxCode}</span>
      )}
    </h2>
  );
}
