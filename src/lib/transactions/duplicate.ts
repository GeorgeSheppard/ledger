import type { Transaction, TransactionInput } from '../domain/types';
import { addMonths } from './dates';

export interface DuplicateBatch {
  accountId: number;
  inputs: TransactionInput[];
}

/**
 * Copies of `rows` for each account, moved `months` months later (same day of the month). Rows
 * keep the order they are given in, and each account gets one batch so it can be added in one step.
 */
export function duplicateBatches(rows: readonly Transaction[], months = 1): DuplicateBatch[] {
  const byAccount = new Map<number, TransactionInput[]>();
  for (const { accountId, date, category, amount, note } of rows) {
    const inputs = byAccount.get(accountId) ?? [];
    inputs.push({ date: addMonths(date, months), category, amount, note });
    byAccount.set(accountId, inputs);
  }
  return [...byAccount].map(([accountId, inputs]) => ({ accountId, inputs }));
}

/** What Undo calls the step: "Duplicate 4 transactions". */
export function duplicateLabel(count: number): string {
  return `Duplicate ${count} transaction${count === 1 ? '' : 's'}`;
}

/** Row numbers of `rows` grouped by account, since rows are numbered within their own account. */
export function rowsByAccount(rows: readonly Transaction[]): Map<number, number[]> {
  const byAccount = new Map<number, number[]>();
  for (const t of rows) byAccount.set(t.accountId, [...(byAccount.get(t.accountId) ?? []), t.row]);
  return byAccount;
}
