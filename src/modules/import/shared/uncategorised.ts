import type { PlanRow } from './importPlan';

/**
 * Rows that will be imported with no category. Skipped duplicates and unreadable rows are never
 * flagged: nothing will be added for them, so there is nothing to fill in.
 */
export function isUncategorised(row: PlanRow): boolean {
  return row.status === 'new' && !!row.input && row.input.category.trim() === '';
}

export function countUncategorised(rows: readonly PlanRow[]): number {
  return rows.filter(isUncategorised).length;
}

/**
 * The line of the next uncategorised row after `afterLine` (or the first one when it is null or
 * past the last), wrapping round to the top. Null when none are left.
 */
export function nextUncategorisedLine(
  rows: readonly PlanRow[],
  afterLine: number | null
): number | null {
  const lines = rows.filter(isUncategorised).map((r) => r.line);
  if (lines.length === 0) return null;
  return lines.find((l) => afterLine === null || l > afterLine) ?? lines[0]!;
}
