import type { IsoDate } from '../domain/types';
import { addMonths } from '../transactions/dates';
import { newId, type Paycheck, type PaycheckList } from './paychecks';

/** The first day from `from` on that no paycheck in `list` is dated, so the copy has its own row group. */
export function nextFreeDate(list: PaycheckList, from: IsoDate): IsoDate {
  const taken = new Set(list.paychecks.map((p) => p.date));
  let date = from;
  while (taken.has(date)) date = addDays(date, 1);
  return date;
}

function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10) as IsoDate;
}

/**
 * A copy of `source` with a new id and every field and line kept, dated the same day `months`
 * months later (as when duplicating transactions). The sheet holds one payslip per date, so if that
 * day is taken the copy moves on to the next free day.
 */
export function duplicatePaycheck(list: PaycheckList, source: Paycheck, months = 1): Paycheck {
  return {
    ...structuredClone(source),
    id: newId(list.paychecks, 'p'),
    date: nextFreeDate(list, addMonths(source.date, months)),
  };
}

/** What Undo calls the step. */
export const DUPLICATE_PAYCHECK_LABEL = 'Duplicate paycheck';
