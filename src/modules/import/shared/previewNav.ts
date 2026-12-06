import type { EditableField } from './rowEdits';

/** Left to right, as the preview shows them. */
export const PREVIEW_FIELDS: readonly EditableField[] = ['date', 'note', 'amount', 'category'];

export interface CellRef {
  line: number;
  field: EditableField;
}

/**
 * Where a key moves to from `from`, among the rows currently shown (`lines`, top to bottom):
 * Enter and Down go to the same field one row down, Up one row up. Returns null at the edges or
 * for other keys, so the caller leaves the key alone.
 */
export function neighbourCell(
  lines: readonly number[],
  from: CellRef,
  key: string,
  shift = false
): CellRef | null {
  const index = lines.indexOf(from.line);
  if (index < 0) return null;
  const step =
    key === 'ArrowDown' || (key === 'Enter' && !shift)
      ? 1
      : key === 'ArrowUp' || key === 'Enter'
        ? -1
        : 0;
  if (step === 0) return null;
  const line = lines[index + step];
  return line === undefined ? null : { line, field: from.field };
}
