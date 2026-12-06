import type { ImportPlan, PlanRow, SkipReason } from './importPlan';

/** Everything about rows that will not be imported, so the screen only has to display it. */

export function isSkipped(row: PlanRow): boolean {
  return row.skip !== undefined;
}

export function skipReason(row: PlanRow): SkipReason | undefined {
  return row.skip;
}

export interface SkipSummary {
  importing: number;
  skipping: number;
  /** Skipped rows grouped by reason, largest first, in plain words (`5 already in account`). */
  parts: string[];
}

const PART_LABELS: Record<SkipReason['kind'], (n: number) => string> = {
  duplicate: (n) => `${n} already in account`,
  unreadable: (n) => `${n} can't be read`,
  'left-out': (n) => `${n} not ${n === 1 ? 'a transaction' : 'transactions'}`,
};

/** "Importing 38 · Skipping 7 (5 already in account, 2 can't be read)". */
export function summarise(plan: Pick<ImportPlan, 'rows' | 'toAdd'>): SkipSummary {
  const tally = new Map<SkipReason['kind'], number>();
  for (const row of plan.rows) {
    if (row.skip) tally.set(row.skip.kind, (tally.get(row.skip.kind) ?? 0) + 1);
  }
  const order = Object.keys(PART_LABELS) as SkipReason['kind'][];
  const parts = [...tally.entries()]
    .sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([kind, n]) => PART_LABELS[kind](n));
  return {
    importing: plan.toAdd.length,
    skipping: [...tally.values()].reduce((a, b) => a + b, 0),
    parts,
  };
}

export function summaryText(summary: SkipSummary): string {
  const importing = `Importing ${summary.importing}`;
  if (summary.skipping === 0) return importing;
  return `${importing} · Skipping ${summary.skipping} (${summary.parts.join(', ')})`;
}
