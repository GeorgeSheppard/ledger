import type { Bucket } from '../../../lib/metrics/buckets';
import type { PeriodNetWorth } from '../../../lib/metrics/netWorth';
import { anchorTime } from '../shared/timeView';

export interface BalancePoint {
  x: number;
  y: number;
  label: string;
}

/**
 * One point per day of a balance, plotted at the end of the day. The line and the hover readout both
 * read these points, so they cannot disagree. Points are daily whatever the axis labels show: with
 * monthly points, hovering anywhere in a month snapped to a month end, so a deposit mid-month moved
 * the line but not the readout.
 */
export function balancePoints(
  buckets: readonly Bucket[],
  worth: readonly PeriodNetWorth[],
  value: (point: PeriodNetWorth) => number,
  label: (bucket: Bucket) => string
): BalancePoint[] {
  return buckets.map((bucket, i) => ({
    x: anchorTime(bucket, 'end'),
    y: value(worth[i]!),
    label: label(bucket),
  }));
}

/** Index of the entry of `xs` (ascending) closest to `time`, or null when there are none. */
export function nearestIndex(xs: readonly number[], time: number): number | null {
  let best: number | null = null;
  let gap = Infinity;
  xs.forEach((x, i) => {
    const d = Math.abs(x - time);
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  return best;
}
