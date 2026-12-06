import { describe, expect, it } from 'vitest';
import { formatBucket } from '../shared/format';
import { buildTimeSeries } from '../../../lib/metrics/timeSeries';
import { makeTransactions } from '../../../lib/metrics/testing';
import { balancePoints, nearestIndex } from './balancePoints';

const ledgers = [
  {
    account: { id: 1, name: 'Current' },
    transactions: makeTransactions(1, [
      ['2026-01-01', 1000, 'Opening'],
      ['2026-06-05', 5000, 'Bonus'],
    ]),
  },
  {
    account: { id: 2, name: 'Savings' },
    transactions: makeTransactions(2, [['2026-03-01', 200, 'Gift']]),
  },
];
const period = { from: '2026-01-01', to: '2026-07-31' };

function readoutAt(date: string, ids: number[]) {
  const series = buildTimeSeries(ledgers, ids, period);
  const buckets = series.buckets('day');
  const points = balancePoints(
    buckets,
    series.netWorth('day'),
    (p) => p.total,
    (b) => formatBucket(b, 'day')
  );
  const time = Date.parse(`${date}T12:00:00Z`);
  return points[
    nearestIndex(
      points.map((p) => p.x),
      time
    )!
  ]!;
}

describe('balance readout', () => {
  it('shows a mid-month deposit on the day it lands, not at the next month end', () => {
    // These two dates are in the same half of a month, so a monthly point read the same for both.
    expect(readoutAt('2026-06-02', [1, 2]).y).toBe(1200);
    expect(readoutAt('2026-06-14', [1, 2]).y).toBe(6200);
  });

  it('reads net worth across every account whichever accounts are switched on', () => {
    expect(readoutAt('2026-06-14', [1]).y).toBe(6200);
    expect(readoutAt('2026-06-14', []).y).toBe(6200);
  });
});

describe('nearestIndex', () => {
  it('finds the closest x', () => {
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestIndex([0, 10, 20], 16)).toBe(2);
  });
  it('returns null with nothing to find', () => {
    expect(nearestIndex([], 5)).toBeNull();
  });
});
