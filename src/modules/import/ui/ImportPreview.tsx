import { useRef, useState } from 'react';
import type { Category } from '../../../lib/domain/types';
import type { ImportPlan, PlanRow } from '../shared/importPlan';
import { isSkipped, summarise, summaryText } from '../shared/skipped';
import { neighbourCell, type CellRef } from '../shared/previewNav';
import type { EditableField } from '../shared/rowEdits';
import { amountToInput } from '../../../lib/transactions/amount';
import { useShortcut } from '../../../state/shortcuts';
import { Card } from '../../../ui/Card';
import { cn } from '../../../ui/cn';
import {
  countUncategorised,
  isUncategorised,
  nextUncategorisedLine,
} from '../shared/uncategorised';
import { Kbd } from '../../../ui/Kbd';
import { Select } from '../../../ui/Select';
import { TextInput } from '../../../ui/TextInput';

type Filter = 'all' | 'new' | 'uncategorised' | 'skipped';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'uncategorised', label: 'Uncategorised' },
  { id: 'skipped', label: 'Skipped' },
];

const CELL = 'border-b border-line px-3 py-2 align-top';

/** Rendering thousands of rows at once is slow and nobody scrolls that far. */
const ROW_LIMIT = 500;

/** Active category names, plus `current` when it is not among them (for example one from the file). */
function categoryOptions(categories: readonly Category[], current: string): string[] {
  const names = categories.filter((c) => !c.archived).map((c) => c.name);
  return current && !names.includes(current) ? [...names, current] : names;
}

/** Which cell an element is, read from its `data-cell="line:field"`. */
function cellOf(element: HTMLElement): CellRef | null {
  const [line, field] = (element.dataset.cell ?? '').split(':');
  return line && field ? { line: Number(line), field: field as EditableField } : null;
}

/** The text a cell starts with: what the user typed, else the row's current value. */
function cellText(row: PlanRow, field: EditableField): string {
  const typed = row.edit?.[field];
  if (typed !== undefined) return typed;
  const input = row.input!;
  return field === 'amount' ? amountToInput(input.amount) : String(input[field]);
}

/** A plain text cell that applies each keystroke straight away, with its error underneath. */
function PreviewInput({
  row,
  field,
  onEdit,
  align,
  placeholder,
}: {
  row: PlanRow;
  field: 'date' | 'note' | 'amount';
  onEdit(line: number, field: EditableField, value: string): void;
  align?: 'right';
  placeholder?: string;
}) {
  const error = field === 'note' ? undefined : row.errors?.[field];
  const errorId = `import-${row.line}-${field}-error`;
  return (
    <>
      <TextInput
        data-cell={`${row.line}:${field}`}
        aria-label={`${field[0]!.toUpperCase()}${field.slice(1)} for line ${row.line}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={cellText(row, field)}
        placeholder={placeholder}
        inputMode={field === 'amount' ? 'decimal' : undefined}
        onChange={(e) => onEdit(row.line, field, e.target.value)}
        className={cn(
          'h-8 border-transparent bg-transparent tabular-nums hover:border-rule',
          isSkipped(row) && 'text-muted line-through',
          align === 'right' && 'text-right',
          field === 'amount' &&
            !error &&
            (isSkipped(row)
              ? 'text-muted'
              : row.input!.amount < 0
                ? 'text-negative'
                : 'text-positive')
        )}
      />
      {error && (
        <span id={errorId} className="mt-0.5 block text-xs text-negative">
          {error}
        </span>
      )}
    </>
  );
}

/**
 * Every row of the file, editable in place. Existing rows are dimmed with a marker instead of a
 * status column; the filter tabs above say how many of each kind there are. `f` cycles the filter.
 * Enter or Down moves to the same cell one row down, Up or Shift+Enter up, Esc undoes the cell.
 */
export function ImportPreview({
  plan,
  categories,
  onEdit,
  onReset,
  forced,
  onToggleForced,
}: {
  plan: ImportPlan;
  /** Offered in each new row's category dropdown. */
  categories: readonly Category[];
  /** Every cell is edited live: each change is applied as it is typed. */
  onEdit(line: number, field: EditableField, value: string): void;
  /** Esc in a cell: go back to the file's value. */
  onReset(line: number, field: EditableField): void;
  /** Lines the user chose to import although they match a transaction already in the account. */
  forced: ReadonlySet<number>;
  onToggleForced(line: number): void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  useShortcut('import.filter', () =>
    setFilter(
      (f) => FILTERS[(FILTERS.findIndex((x) => x.id === f) + 1) % FILTERS.length]?.id ?? 'all'
    )
  );

  const table = useRef<HTMLTableElement>(null);
  const rows = plan.rows.filter((r) =>
    filter === 'all'
      ? true
      : filter === 'uncategorised'
        ? isUncategorised(r)
        : filter === 'skipped'
          ? isSkipped(r)
          : r.status === 'new'
  );
  const summary = summarise(plan);
  const visible = rows.slice(0, ROW_LIMIT);
  const uncategorised = countUncategorised(plan.rows);
  const lastJump = useRef<number | null>(null);
  const jumpToNext = () => {
    const line = nextUncategorisedLine(visible, lastJump.current);
    if (line === null) return;
    lastJump.current = line;
    const select = table.current?.querySelector<HTMLElement>(`[data-cell="${line}:category"]`);
    select?.scrollIntoView({ block: 'center' });
    select?.focus();
  };
  // Only readable rows have cells to move between.
  const shown = visible.filter((r) => r.input).map((r) => r.line);
  const count = (id: Filter) =>
    id === 'all'
      ? plan.rows.length
      : id === 'uncategorised'
        ? uncategorised
        : id === 'skipped'
          ? summary.skipping
          : plan.counts.new;

  return (
    <section className="flex flex-col gap-3" aria-label="Preview">
      <p className="text-sm font-semibold text-fg" role="status">
        {summaryText(summary)}
        {forced.size > 0 && (
          <span className="font-normal text-muted"> · {forced.size} duplicate(s) kept</span>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1" role="tablist">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-full border border-transparent px-2.5 py-1 text-sm text-muted hover:bg-surface-hover',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              filter === id && 'border-line bg-surface font-semibold text-fg'
            )}
            onClick={() => setFilter(id)}
          >
            {label}
            <span className="text-xs tabular-nums">{count(id)}</span>
          </button>
        ))}
        <Kbd shortcut="import.filter" className="text-muted" />
        {uncategorised > 0 && (
          <button
            type="button"
            className="ml-auto cursor-pointer rounded-md border border-attention bg-attention-bg px-2.5 py-1 text-sm font-semibold text-attention focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            onClick={jumpToNext}
          >
            {uncategorised} uncategorised · next ↓
          </button>
        )}
      </div>

      <Card className="max-h-[60vh] overflow-auto">
        <table
          className="w-full border-collapse text-sm [&_tbody_tr:last-child_td]:border-b-0"
          onKeyDown={(event) => {
            const target = event.target as HTMLElement;
            const from = cellOf(target);
            if (!from || target.tagName !== 'INPUT') return;
            if (event.key === 'Escape') {
              onReset(from.line, from.field);
              event.stopPropagation();
              return;
            }
            const next = neighbourCell(shown, from, event.key, event.shiftKey);
            if (!next) return;
            event.preventDefault();
            table.current
              ?.querySelector<HTMLElement>(`[data-cell="${next.line}:${next.field}"]`)
              ?.focus();
          }}
          ref={table}
        >
          <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
            <tr>
              <th className={cn(CELL, 'w-px text-right font-semibold')}>Line</th>
              <th className={cn(CELL, 'font-semibold')}>Date</th>
              <th className={cn(CELL, 'font-semibold')}>Note</th>
              <th className={cn(CELL, 'text-right font-semibold')}>Amount</th>
              <th className={cn(CELL, 'font-semibold')}>Category</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={row.line}
                className={cn(
                  isSkipped(row) && 'text-muted shadow-[inset_3px_0_0_var(--color-rule)]',
                  isUncategorised(row) &&
                    'bg-attention-bg shadow-[inset_3px_0_0_var(--color-attention)]'
                )}
              >
                <td className={cn(CELL, 'text-right text-xs text-muted tabular-nums')}>
                  <span className="inline-flex items-center gap-1.5">{row.line}</span>
                </td>
                {row.input ? (
                  <>
                    <td className={cn(CELL, 'w-36')}>
                      <PreviewInput
                        row={row}
                        field="date"
                        onEdit={onEdit}
                        placeholder="YYYY-MM-DD"
                      />
                    </td>
                    <td className={cn(CELL, 'min-w-48')}>
                      <PreviewInput row={row} field="note" onEdit={onEdit} />
                      {row.skip && (
                        <span className="mt-0.5 flex items-center gap-2 text-xs">
                          <span className="font-semibold">Skipped</span>
                          <span>{row.skip.label}</span>
                          <button
                            type="button"
                            className="cursor-pointer rounded-sm font-semibold text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            onClick={() => onToggleForced(row.line)}
                          >
                            Import anyway
                          </button>
                        </span>
                      )}
                      {!row.skip && forced.has(row.line) && (
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                          <span>
                            Importing although it matches a transaction already in the account.
                          </span>
                          <button
                            type="button"
                            className="cursor-pointer rounded-sm font-semibold text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            onClick={() => onToggleForced(row.line)}
                          >
                            Skip it
                          </button>
                        </span>
                      )}
                    </td>
                    <td className={cn(CELL, 'w-32')}>
                      <PreviewInput row={row} field="amount" onEdit={onEdit} align="right" />
                    </td>
                    <td className={CELL}>
                      {row.status === 'new' ? (
                        <div className="flex items-center gap-2">
                          <Select
                            data-cell={`${row.line}:category`}
                            aria-label={`Category for line ${row.line}`}
                            value={row.input.category}
                            onChange={(e) => onEdit(row.line, 'category', e.target.value)}
                            className={cn(
                              isUncategorised(row) &&
                                'border-attention font-semibold text-attention'
                            )}
                          >
                            <option value="">
                              {isUncategorised(row) ? 'Choose category' : 'Uncategorised'}
                            </option>
                            {categoryOptions(categories, row.input.category).map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </Select>
                          {row.categorySource === 'suggested' && (
                            <span
                              className="text-xs text-muted"
                              title="Guessed from past transactions with the same note"
                            >
                              suggested
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="line-through">{row.input.category}</span>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={4} className={CELL}>
                    <span className="flex items-center gap-2 text-xs">
                      <span className="font-semibold">Skipped</span>
                      <span className={row.status === 'invalid' ? 'text-negative' : undefined}>
                        {row.skip?.label}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-sm text-muted tabular-nums line-through">
                      {row.cells.join(', ')}
                    </span>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className={cn(CELL, 'text-center text-muted')}>
                  No rows here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      {rows.length > ROW_LIMIT && (
        <p className="text-center text-sm text-muted">
          Showing the first {ROW_LIMIT} of {rows.length} rows. All of them will be imported.
        </p>
      )}
    </section>
  );
}
