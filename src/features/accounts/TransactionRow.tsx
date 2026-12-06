import { Fragment, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { Category, Transaction } from '../../lib/domain/types';
import { formatAmount } from '../../lib/transactions/amount';
import { COLUMN_ORDER, type TransactionColumn } from '../../lib/transactions/columns';
import { formatDay, yearOf } from '../../lib/transactions/dates';
import type { DraftField } from '../../lib/transactions/draft';
import type { ClickModifiers } from '../../lib/transactions/selection';
import { categoryColor } from '../../lib/categories/categories';
import { cn } from '../../ui/cn';
import type { MenuItem } from '../../ui/Menu';
import { MoreButton } from '../../ui/MoreButton';
import { CategoryChip } from '../categories/CategoryChip';
import { selectableRow, TRANSACTION_GRID, TRANSACTION_GRID_STYLE } from './rowStyles';

interface TransactionRowProps {
  transaction: Transaction;
  categories: Category[];
  selected: boolean;
  /**
   * A click on the row. `field` is the cell that was clicked. The table decides what it means: a
   * plain click edits that cell straight away; Ctrl/⌘ and Shift
   * click extend the selection (the checkbox is the usual way to select).
   */
  onActivate(transaction: Transaction, field: DraftField, modifiers: ClickModifiers): void;
  /** The row's checkbox was clicked; Shift selects the range from the last one. */
  onToggle(transaction: Transaction, range: boolean): void;
  /** Right-click on the row, at the pointer's position. */
  onContextMenu(transaction: Transaction, x: number, y: number): void;
  /** Whether any row is selected, which keeps every checkbox visible. */
  selecting: boolean;
  menuItems: readonly MenuItem[];
  /** The account's name, shown in place of the running total where the list mixes accounts. */
  accountName?: string;
}

export function TransactionRow({
  transaction,
  categories,
  selected,
  onActivate,
  onToggle,
  onContextMenu,
  selecting,
  menuItems,
  accountName,
}: TransactionRowProps) {
  const fieldOf = (event: MouseEvent<HTMLDivElement>) =>
    ((event.target as HTMLElement).closest<HTMLElement>('[data-field]')?.dataset.field ??
      'note') as DraftField;

  const onClick = (event: MouseEvent<HTMLDivElement>) =>
    onActivate(transaction, fieldOf(event), {
      range: event.shiftKey,
      toggle: event.ctrlKey || event.metaKey,
    });

  const cells: Record<TransactionColumn, ReactNode> = {
    date: (
      <div
        role="cell"
        className="text-xs whitespace-nowrap text-muted tabular-nums md:text-sm"
        data-field="date"
      >
        {formatDay(transaction.date)}
        <span className="max-md:block md:ml-1">{yearOf(transaction.date)}</span>
      </div>
    ),
    note: (
      <div role="cell" className="truncate" data-field="note">
        {transaction.note || <span className="text-muted/60">No note</span>}
      </div>
    ),
    amount: (
      <div
        role="cell"
        className={cn(
          'text-right whitespace-nowrap tabular-nums',
          transaction.amount > 0 && 'text-positive'
        )}
        data-field="amount"
      >
        {formatAmount(transaction.amount, { signed: true })}
      </div>
    ),
    total: (
      <div
        role="cell"
        className={cn(
          'text-muted max-md:hidden',
          accountName === undefined ? 'text-right whitespace-nowrap tabular-nums' : 'truncate pl-2'
        )}
        title={accountName}
      >
        {accountName ?? formatAmount(transaction.total)}
      </div>
    ),
    category: (
      <div
        role="cell"
        className="min-w-0"
        data-field="category"
        title={transaction.category || 'Uncategorised'}
      >
        <CategoryChip
          name={transaction.category}
          categories={categories}
          className="max-md:hidden"
        />
        <span
          className="block size-2 rounded-full bg-(--chip) md:hidden"
          style={{ '--chip': categoryColor(categories, transaction.category) } as CSSProperties}
          aria-hidden="true"
        />
      </div>
    ),
  };

  return (
    <div
      role="row"
      aria-selected={selected}
      data-row-id={transaction.id}
      className={selectableRow(
        selected,
        cn(
          TRANSACTION_GRID,
          'group relative h-full select-none max-md:grid-cols-[3rem_minmax(0,1fr)_auto_0.5rem_28px] max-md:gap-x-2'
        )
      )}
      style={TRANSACTION_GRID_STYLE}
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenu(transaction, event.clientX, event.clientY);
      }}
      // Shift+click would otherwise also select the text between the two rows.
      onMouseDown={(event) => event.shiftKey && event.preventDefault()}
    >
      <input
        type="checkbox"
        checked={selected}
        aria-label={`Select ${transaction.note || 'transaction'}`}
        className={cn(
          'absolute top-1/2 left-3 size-4 -translate-y-1/2 cursor-pointer accent-accent focus-visible:opacity-100',
          selected || selecting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
        onClick={(event) => {
          event.stopPropagation();
          onToggle(transaction, event.shiftKey);
        }}
        onChange={() => {}}
      />
      {COLUMN_ORDER.map((column) => (
        <Fragment key={column}>{cells[column]}</Fragment>
      ))}
      <div role="cell" className="flex justify-end">
        <MoreButton label={`Actions for ${transaction.note || 'transaction'}`} items={menuItems} />
      </div>
    </div>
  );
}
