import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { Category } from '../../lib/domain/types';
import { shouldSubmitOnEnter } from '../../lib/transactions/editorEvents';
import { formatAmount } from '../../lib/transactions/amount';
import type { DraftErrors, DraftField, TransactionDraft } from '../../lib/transactions/draft';
import { cn } from '../../ui/cn';
import { TextInput } from '../../ui/TextInput';
import { CategoryPicker } from '../categories/CategoryPicker';
import { EDITOR_FOOTER, EDITOR_PANEL, ROW_GUTTER, TRANSACTION_GRID } from './rowStyles';

const FIELDS: DraftField[] = ['date', 'category', 'note', 'amount'];

interface TransactionEditorProps {
  draft: TransactionDraft;
  errors: DraftErrors;
  /** The categories this account offers (global ones plus its own). */
  categories: Category[];
  /** Every category, for colours and name checks. Defaults to `categories`. */
  allCategories?: Category[];
  isNew: boolean;
  /** Running total of the row being edited, shown for context. */
  total?: number;
  /** Which field gets focus. Changing `focusKey` re-applies it (e.g. after a failed save). */
  focusField: DraftField;
  focusKey: number;
  onChange(draft: TransactionDraft): void;
  onSave(): void;
  onCreateCategory(name: string): Promise<void>;
  /** Up/Down in a cell: edit the same cell of the row above or below. */
  onMoveRow?(delta: 1 | -1, field: DraftField): void;
}

/** A transaction row turned into inputs. Enter or ⌘↵ saves, Escape cancels. */
export function TransactionEditor({
  draft,
  errors,
  categories,
  allCategories,
  isNew,
  total,
  focusField,
  focusKey,
  onChange,
  onSave,
  onCreateCategory,
  onMoveRow,
}: TransactionEditorProps) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>(`[data-field="${focusField}"] input`)?.focus();
  }, [focusField, focusKey]);

  // Spreadsheet-style movement. Left/Right step to the neighbouring cell once the caret has nothing
  // left to move over (a freshly focused cell has its text selected, so that is straight away), and
  // Up/Down in the note and amount cells go to the row above or below. The date keeps its arrows
  // for its day, month and year parts; Tab reaches the cells either side of it.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (shouldSubmitOnEnter(event, (event.target as HTMLElement).tagName)) {
      event.preventDefault();
      onSave();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const input = event.target as HTMLInputElement;
    const field = input.closest<HTMLElement>('[data-field]')?.dataset.field as
      DraftField | undefined;
    if (!field || field === 'date' || input.tagName !== 'INPUT') return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const forward = event.key === 'ArrowRight';
      const { selectionStart: from, selectionEnd: to, value } = input;
      const whole = from === 0 && to === value.length;
      const atEdge = from === to && from === (forward ? value.length : 0);
      const next = FIELDS[FIELDS.indexOf(field) + (forward ? 1 : -1)];
      if (!next || !(whole || atEdge)) return;
      event.preventDefault();
      const target = formRef.current?.querySelector<HTMLInputElement>(
        `[data-field="${next}"] input`
      );
      target?.focus();
      if (next !== 'date') target?.select();
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && field !== 'category') {
      if (!onMoveRow) return;
      event.preventDefault();
      onMoveRow(event.key === 'ArrowDown' ? 1 : -1, field);
    }
  };

  const set = (field: DraftField) => (value: string) => onChange({ ...draft, [field]: value });
  const errorList = Object.values(errors);

  return (
    <form
      ref={formRef}
      className={EDITOR_PANEL}
      data-editor={isNew ? 'new' : 'edit'}
      aria-label={isNew ? 'New transaction' : 'Edit transaction'}
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div
        className={cn(TRANSACTION_GRID, ROW_GUTTER, 'items-center px-3 py-2 max-md:grid-cols-2')}
      >
        <Cell field="date">
          <TextInput
            type="date"
            aria-label="Date"
            aria-invalid={!!errors.date || undefined}
            value={draft.date}
            onChange={(e) => set('date')(e.target.value)}
          />
        </Cell>
        <Cell field="category">
          <CategoryPicker
            value={draft.category}
            categories={categories}
            allCategories={allCategories}
            onChange={set('category')}
            onCreate={onCreateCategory}
            onMoveRow={onMoveRow && ((delta) => onMoveRow(delta, 'category'))}
          />
        </Cell>
        <Cell field="note">
          <TextInput
            aria-label="Note"
            placeholder="What was it?"
            value={draft.note}
            onChange={(e) => set('note')(e.target.value)}
          />
        </Cell>
        <Cell field="amount">
          <TextInput
            className="text-right tabular-nums"
            aria-label="Amount"
            inputMode="decimal"
            placeholder="-0.00"
            aria-invalid={!!errors.amount || undefined}
            value={draft.amount}
            onChange={(e) => set('amount')(e.target.value)}
          />
        </Cell>
        <div
          className="text-right text-sm text-muted tabular-nums max-md:hidden"
          aria-label="Total"
        >
          {total === undefined ? '' : formatAmount(total)}
        </div>
        <span className="max-md:hidden" aria-hidden="true" />
      </div>
      <div className={EDITOR_FOOTER}>
        <p
          className={cn('text-[0.8125rem] text-muted', errorList.length && 'text-negative')}
          role={errorList.length ? 'alert' : undefined}
        >
          {errorList.length
            ? errorList.join('. ')
            : 'Negative amounts are money out, positive is money in. Changes save as you move on; Esc closes, Ctrl+Z undoes.'}
        </p>
      </div>
    </form>
  );
}

function Cell({ field, children }: { field: DraftField; children: ReactNode }) {
  return (
    <div data-field={field} className={cn(field === 'note' && 'max-md:col-span-2')}>
      {children}
    </div>
  );
}
