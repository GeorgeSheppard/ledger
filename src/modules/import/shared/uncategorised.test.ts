import { describe, expect, it } from 'vitest';
import type { PlanRow } from './importPlan';
import { countUncategorised, isUncategorised, nextUncategorisedLine } from './uncategorised';

const row = (line: number, status: PlanRow['status'], category?: string): PlanRow => ({
  line,
  cells: [],
  status,
  input:
    category === undefined ? undefined : { date: '2026-01-01', note: 'x', amount: -100, category },
});

const rows = [
  row(2, 'new', ''),
  row(3, 'new', 'Groceries'),
  row(4, 'existing', ''),
  row(5, 'invalid'),
  row(6, 'new', '  '),
  row(7, 'new', ''),
];

describe('uncategorised rows', () => {
  it('flags only new rows with a blank category', () => {
    expect(rows.map(isUncategorised)).toEqual([true, false, false, false, true, true]);
  });
  it('counts them', () => {
    expect(countUncategorised(rows)).toBe(3);
    expect(countUncategorised([])).toBe(0);
  });
  it('stops flagging a row once it has a category', () => {
    expect(countUncategorised([row(2, 'new', 'Fun')])).toBe(0);
  });
  it('finds the next one, wrapping round', () => {
    expect(nextUncategorisedLine(rows, null)).toBe(2);
    expect(nextUncategorisedLine(rows, 2)).toBe(6);
    expect(nextUncategorisedLine(rows, 7)).toBe(2);
    expect(nextUncategorisedLine([row(3, 'new', 'Fun')], null)).toBeNull();
  });
});
