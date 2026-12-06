import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { FAKE_PAYSLIPS } from './fakePayslips';
import { PayslipCollapsible } from './PayslipCollapsible';
import { PayslipColumns } from './PayslipColumns';
import { PayslipGrid } from './PayslipGrid';
import { PayslipStacked } from './PayslipStacked';

/**
 * Exploration only: four layouts for a payslip, none used by the app. Each story shows the same
 * invented payslips (two income lines, one benefit in kind, four deductions).
 */
const meta = { title: 'Explore/Paycheck layouts' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const Page = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto flex max-w-3xl flex-col gap-3 p-6">{children}</div>
);
const [latest] = FAKE_PAYSLIPS;

/** A: headings with subtotals, lines indented beneath. */
export const AStacked: Story = {
  render: () => (
    <Page>
      {FAKE_PAYSLIPS.slice(0, 3).map((p, i) => (
        <PayslipStacked key={p.id} paycheck={p} selected={i === 0} />
      ))}
    </Page>
  ),
};

/** B: income on the left, deductions on the right. */
export const BColumns: Story = {
  render: () => (
    <Page>
      {FAKE_PAYSLIPS.slice(0, 3).map((p, i) => (
        <PayslipColumns key={p.id} paycheck={p} selected={i === 0} />
      ))}
    </Page>
  ),
};

/** C: summary rows; the newest is open. */
export const CCollapsible: Story = {
  render: () => (
    <Page>
      {FAKE_PAYSLIPS.map((p, i) => (
        <PayslipCollapsible key={p.id} paycheck={p} defaultOpen={i === 0} selected={i === 0} />
      ))}
    </Page>
  ),
};

/** D: payslips as columns, line names as rows. */
export const DGrid: Story = {
  render: () => (
    <div className="mx-auto max-w-4xl p-6">
      <PayslipGrid paychecks={FAKE_PAYSLIPS} selectedId={latest!.id} />
    </div>
  ),
};
