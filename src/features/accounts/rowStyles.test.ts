import { describe, expect, it } from 'vitest';
import { cn } from '../../ui/cn';
import { selectableRow, TRANSACTION_GRID } from './rowStyles';

describe('transaction grid padding', () => {
  // Rows, header and editor all start from TRANSACTION_GRID. A later `px-*` would silently
  // overwrite its left gutter (the checkbox column) and shift the columns out of line.
  it('keeps the checkbox gutter when merged after the row styles', () => {
    const row = cn(selectableRow(false, TRANSACTION_GRID));
    expect(row).toContain('pl-9');
    expect(row).toContain('pr-3');
  });

  it('gives every user of the grid the same left inset', () => {
    expect(TRANSACTION_GRID).toContain('border-l-3');
    expect(TRANSACTION_GRID).toContain('pl-9');
  });
});
