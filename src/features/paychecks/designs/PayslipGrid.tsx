import {
  grossPay,
  netPay,
  totalBenefits,
  totalDeductions,
  totalIncome,
  type PayLine,
  type Paycheck,
} from '../../../lib/paychecks/paychecks';
import { cn } from '../../../ui/cn';
import { Amount, payslipLabel } from './parts';

type Key = 'income' | 'benefits' | 'deductions';
const GROUPS: { key: Key; title: string; total: (p: Paycheck) => number }[] = [
  { key: 'income', title: 'Income', total: totalIncome },
  { key: 'benefits', title: 'Benefits in kind', total: totalBenefits },
  { key: 'deductions', title: 'Deductions', total: totalDeductions },
];

/** Line names that appear on any payslip, in the order first seen, so rows line up across months. */
function lineNames(paychecks: Paycheck[], key: Key): string[] {
  const names: string[] = [];
  for (const p of [...paychecks].reverse())
    for (const l of p[key]) if (!names.includes(l.name)) names.push(l.name);
  return names;
}
const find = (lines: PayLine[], name: string) => lines.find((l) => l.name === name);

/**
 * Option D (a different idea): paychecks become columns and line names become rows, like a
 * spreadsheet. The same line sits in the same row on every payslip, so a change in tax or pension
 * reads straight down or across. Clicking a column header edits that payslip.
 */
export function PayslipGrid({
  paychecks,
  selectedId,
  onEdit,
}: {
  paychecks: Paycheck[];
  selectedId?: string;
  onEdit?(paycheck: Paycheck): void;
}) {
  const cell = 'px-3 py-1 text-right text-sm';
  return (
    <div className="overflow-x-auto rounded-md border-2 border-rule bg-surface">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-rule">
            <th className="px-3 py-2 text-left text-sm font-semibold">Payslip</th>
            {paychecks.map((p) => (
              <th
                key={p.id}
                scope="col"
                className={cn(
                  'px-3 py-2 text-right text-sm font-semibold',
                  p.id === selectedId && 'bg-surface-hover'
                )}
              >
                <button
                  type="button"
                  className="cursor-pointer font-semibold underline-offset-2 hover:underline"
                  aria-label={`Edit paycheck from ${payslipLabel(p)}`}
                  onClick={() => onEdit?.(p)}
                >
                  {payslipLabel(p)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        {GROUPS.map(({ key, title, total }) => {
          const names = lineNames(paychecks, key);
          if (names.length === 0) return null;
          return (
            <tbody key={key} className="border-b border-line">
              <tr className="bg-surface-hover">
                <th scope="row" className="px-3 py-1 text-left text-sm font-semibold">
                  {title}
                </th>
                {paychecks.map((p) => (
                  <td key={p.id} className={cn(cell, 'font-semibold')}>
                    <Amount value={total(p)} />
                  </td>
                ))}
              </tr>
              {names.map((name) => (
                <tr key={name}>
                  <th
                    scope="row"
                    className="py-1 pr-3 pl-7 text-left text-sm font-normal text-muted"
                  >
                    {name}
                  </th>
                  {paychecks.map((p) => {
                    const line = find(p[key], name);
                    return (
                      <td key={p.id} className={cell}>
                        {line ? (
                          <Amount value={line.amount} />
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          );
        })}
        <tfoot>
          <tr className="border-t-2 border-rule text-sm">
            <th scope="row" className="px-3 py-1 text-left font-normal text-muted">
              Gross
            </th>
            {paychecks.map((p) => (
              <td key={p.id} className={cell}>
                <Amount value={grossPay(p)} />
              </td>
            ))}
          </tr>
          <tr className="text-sm font-semibold">
            <th scope="row" className="px-3 py-1 text-left">
              Take-home
            </th>
            {paychecks.map((p) => (
              <td key={p.id} className={cell}>
                <Amount value={netPay(p)} />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
