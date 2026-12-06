import type { TransactionInput } from '../../../lib/domain/types';
import { parseAmount } from '../../../lib/transactions/amount';
import { isIsoDate } from '../../../lib/transactions/dates';

/**
 * Corrections the user typed into the import preview. Values are the raw text of each cell, so a
 * half-typed date survives re-renders; `applyRowEdit` turns them into a transaction and reports
 * what could not be read.
 */

export type EditableField = 'date' | 'note' | 'amount' | 'category';

export type RowEdit = Partial<Record<EditableField, string>>;

/** Edits by `PlanRow.line`. */
export type RowEdits = Readonly<Record<number, RowEdit>>;

export type RowEditErrors = Partial<Record<'date' | 'amount', string>>;

export interface AppliedEdit {
  /** `input` with every readable edit applied. Unreadable ones leave the file's value. */
  input: TransactionInput;
  errors: RowEditErrors;
}

/**
 * Applies `edit` to a row read from the file. Amounts are taken exactly as typed, in money terms
 * (spending negative): the "invert amounts" switch only applies to values read from the file.
 * Category is not handled here, since it also depends on the category list and suggestions.
 */
export function applyRowEdit(input: TransactionInput, edit: RowEdit | undefined): AppliedEdit {
  const result: TransactionInput = { ...input };
  const errors: RowEditErrors = {};
  if (edit?.date !== undefined) {
    const date = edit.date.trim();
    if (isIsoDate(date)) result.date = date;
    else errors.date = 'Enter a date as YYYY-MM-DD';
  }
  if (edit?.amount !== undefined) {
    const amount = parseAmount(edit.amount);
    if (amount === null) errors.amount = 'Enter an amount, e.g. -12.50';
    else if (amount === 0) errors.amount = 'Amount cannot be zero';
    else result.amount = amount;
  }
  if (edit?.note !== undefined) result.note = edit.note.trim();
  return { input: result, errors };
}

/** Sets one field of one row's edit. Returns a new object. */
export function withFieldEdit(
  edits: RowEdits,
  line: number,
  field: EditableField,
  value: string
): RowEdits {
  return { ...edits, [line]: { ...edits[line], [field]: value } };
}

/** Drops one field's edit, so the row goes back to the file's value. */
export function withoutFieldEdit(edits: RowEdits, line: number, field: EditableField): RowEdits {
  const current = edits[line];
  if (!current || !(field in current)) return edits;
  const rest = { ...current };
  delete rest[field];
  return { ...edits, [line]: rest };
}
