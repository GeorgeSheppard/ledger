import type { CategoryIndex } from '../../../lib/categories/suggest';
import type { Category, Transaction, TransactionInput } from '../../../lib/domain/types';
import { applyMapping, mappingProblems, type ColumnMapping, type CsvTable } from './mapping';
import { reconcile } from './reconcile';
import { applyRowEdit, type RowEdit, type RowEditErrors, type RowEdits } from './rowEdits';

/**
 * Everything the import screen shows and does, computed in one pass: each row's status, the
 * transactions to add (oldest first, as the sheet is), and any categories that need creating.
 */

export type PlanRowStatus = 'new' | 'existing' | 'invalid' | 'left-out';

/**
 * Why a row will not be imported, worked out once here so every screen says the same thing. Rows
 * that will be imported have none.
 */
export interface SkipReason {
  kind: 'duplicate' | 'unreadable' | 'left-out';
  /** Plain-language reason, short enough to sit under the note. */
  label: string;
}

export interface PlanRow {
  line: number;
  cells: string[];
  status: PlanRowStatus;
  input?: TransactionInput;
  error?: string;
  /** Set on every row that will not be imported. */
  skip?: SkipReason;
  /**
   * Where `input.category` came from: the file, a guess from past transactions with the same
   * note, or the user's choice in the preview. `none` when it is blank.
   */
  categorySource?: 'file' | 'suggested' | 'edited' | 'none';
  /**
   * Edits the user typed that cannot be read. The row still shows the file's value for that
   * field, but is left out of `toAdd` until the edit is fixed.
   */
  errors?: RowEditErrors;
  /** The raw text the user typed, so the cells can show it even when it is unreadable. */
  edit?: RowEdit;
}

export interface ImportPlan {
  rows: PlanRow[];
  /** Problems with the mapping itself. When non-empty, `rows` is empty. */
  problems: string[];
  toAdd: TransactionInput[];
  /** Category names used by new rows that are not in the category list yet. */
  newCategories: string[];
  /** Rows with an unreadable edit. While this is above zero the import should not go ahead. */
  editErrors: number;
  counts: Record<PlanRowStatus, number>;
}

const CATEGORY_COLORS = ['#4f7cff', '#2f9e6b', '#e8913a', '#8e6bd6', '#c2577f', '#3aa6b9'];

/** Matches category names case-insensitively to the existing list so `groceries` → `Groceries`. */
function canonicalCategory(name: string, categories: readonly Category[]): string {
  const trimmed = name.trim();
  return categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase())?.name ?? trimmed;
}

export function buildImportPlan(
  table: CsvTable,
  mapping: ColumnMapping,
  existing: readonly Transaction[],
  categories: readonly Category[],
  /** Fills blank categories from past transactions with the same note, or failing that the same amount in this account. */
  suggestions?: CategoryIndex,
  /**
   * What the user changed in the preview, by line. Applied before suggestions and duplicate
   * matching, so editing a date, amount or note re-checks both.
   */
  edits: RowEdits = {},
  /** Lines the user chose to import even though they match a transaction already in the account. */
  forced: ReadonlySet<number> = new Set()
): ImportPlan {
  const problems = mappingProblems(mapping);
  const counts: Record<PlanRowStatus, number> = { new: 0, existing: 0, invalid: 0, 'left-out': 0 };
  if (problems.length)
    return { rows: [], problems, toAdd: [], newCategories: [], editErrors: 0, counts };

  const mapped = applyMapping(table, mapping).map((row) => {
    if (!row.input) return row;
    const edit = edits[row.line];
    const applied = applyRowEdit(row.input, edit);
    const input = applied.input;
    const fromFile = canonicalCategory(input.category, categories);
    const edited = edit?.category;
    const guess = fromFile === '' ? suggestions?.suggest(input.note, input.amount) : undefined;
    const category =
      edited !== undefined ? canonicalCategory(edited, categories) : (guess ?? fromFile);
    const categorySource: PlanRow['categorySource'] =
      edited !== undefined ? 'edited' : guess ? 'suggested' : category ? 'file' : 'none';
    const errors = Object.keys(applied.errors).length ? applied.errors : undefined;
    return { ...row, input: { ...input, category }, categorySource, errors, edit };
  });
  const valid = mapped.filter((r) => r.input);
  const statuses = reconcile(
    valid.map((r) => r.input!),
    existing
  );
  let next = 0;
  const readable: PlanRow[] = mapped.map((r) => {
    if (!r.input) {
      const error = r.error ?? "Couldn't read this row";
      return {
        line: r.line,
        cells: r.cells,
        error,
        status: 'invalid',
        skip: { kind: 'unreadable', label: error },
      };
    }
    const matched = statuses[next++] === 'existing' && !forced.has(r.line);
    return {
      line: r.line,
      cells: r.cells,
      input: r.input,
      categorySource: r.categorySource,
      errors: r.errors,
      edit: r.edit,
      status: matched ? 'existing' : 'new',
      skip: matched
        ? { kind: 'duplicate', label: 'Already in this account: same date and amount' }
        : undefined,
    };
  });
  const leftOut: PlanRow[] = (table.leftOut ?? []).map((l) => ({
    line: l.line,
    cells: l.cells,
    status: 'left-out',
    skip: { kind: 'left-out', label: l.reason },
  }));
  const rows = [...readable, ...leftOut].sort((a, b) => a.line - b.line);
  for (const r of rows) counts[r.status]++;

  const toAdd = rows
    .filter((r) => r.status === 'new' && !r.errors)
    .map((r) => r.input!)
    .sort((a, b) => a.date.localeCompare(b.date));

  const known = new Set(categories.map((c) => c.name));
  const newCategories = [...new Set(toAdd.map((t) => t.category))].filter(
    (name) => name !== '' && !known.has(name)
  );

  const editErrors = rows.filter((r) => r.errors).length;

  return { rows, problems, toAdd, newCategories, editErrors, counts };
}

/** The category list with `names` appended, each given a colour from a fixed palette. */
export function withNewCategories(
  categories: readonly Category[],
  names: readonly string[]
): Category[] {
  return [
    ...categories,
    ...names.map((name, i) => ({
      name,
      color: CATEGORY_COLORS[(categories.length + i) % CATEGORY_COLORS.length] ?? '#4f7cff',
    })),
  ];
}
