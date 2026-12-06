import { formatMoney } from '../../modules/graphs/shared/format';
import type { BreakdownSection } from '../../lib/paychecks/breakdown';
import { paycheckBreakdown } from '../../lib/paychecks/breakdown';
import type { Paycheck } from '../../lib/paychecks/paychecks';

function Amount({ value, className }: { value: number; className?: string }) {
  return <span className={`text-right tabular-nums ${className ?? ''}`}>{formatMoney(value)}</span>;
}

function Section({ title, total, lines }: BreakdownSection) {
  return (
    <section>
      <div className="flex items-baseline justify-between border-b border-line pb-1 text-sm font-semibold">
        <h3>{title}</h3>
        <Amount value={total} />
      </div>
      <ul className="py-1 text-sm">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between py-0.5 pl-4">
            <span className="text-muted">{l.name}</span>
            <Amount value={l.amount} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A payslip's categories, each with a subtotal and its lines beneath, then gross and take-home. */
export function PaycheckBreakdown({ paycheck }: { paycheck: Paycheck }) {
  const { sections, gross, takeHome } = paycheckBreakdown(paycheck);
  return (
    <>
      <div className="flex flex-col gap-2">
        {sections.map((s) => (
          <Section key={s.kind} {...s} />
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t-2 border-rule pt-2 text-sm font-semibold">
        <span>
          Gross <Amount value={gross} className="ml-1 font-normal" />
        </span>
        <span>
          Take-home <Amount value={takeHome} className="ml-1" />
        </span>
      </div>
    </>
  );
}
