/**
 * The one definition of the transaction columns' order, shared by the table header, the rows, the
 * inline editor and keyboard navigation so they cannot drift apart. The running total leads, and
 * the amount sits before the category so the amount is entered first and the category can follow.
 */
export type TransactionColumn = 'date' | 'note' | 'amount' | 'total' | 'category';

export const COLUMN_ORDER: readonly TransactionColumn[] = [
  'total',
  'date',
  'note',
  'amount',
  'category',
];

/** Money columns are right-aligned in the header, rows and editor alike; the rest are left-aligned. */
export const COLUMN_ALIGN: Record<TransactionColumn, 'left' | 'right'> = {
  total: 'right',
  date: 'left',
  note: 'left',
  amount: 'right',
  category: 'left',
};

/** The columns that can be edited, in tab order. `total` is computed. */
export type EditableColumn = Exclude<TransactionColumn, 'total'>;

export const EDIT_ORDER: readonly EditableColumn[] = COLUMN_ORDER.filter(
  (column): column is EditableColumn => column !== 'total'
);

const WIDTHS: Record<TransactionColumn, string> = {
  date: '112px',
  note: 'minmax(0,1fr)',
  amount: '120px',
  total: '120px',
  category: 'minmax(120px,190px)',
};

/** CSS `grid-template-columns` for the columns in order, plus the row's menu button. */
export const GRID_TEMPLATE = [...COLUMN_ORDER.map((c) => WIDTHS[c]), '32px'].join(' ');

/** The editable column next to `field`, or undefined at either end. */
export function neighbourColumn(field: EditableColumn, delta: 1 | -1): EditableColumn | undefined {
  return EDIT_ORDER[EDIT_ORDER.indexOf(field) + delta];
}
