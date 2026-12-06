import { describe, expect, it } from 'vitest';
import { neighbourCell } from './previewNav';

const lines = [2, 3, 5];

describe('neighbourCell', () => {
  it('moves down on Enter and ArrowDown, keeping the field', () => {
    expect(neighbourCell(lines, { line: 2, field: 'note' }, 'Enter')).toEqual({
      line: 3,
      field: 'note',
    });
    expect(neighbourCell(lines, { line: 3, field: 'amount' }, 'ArrowDown')).toEqual({
      line: 5,
      field: 'amount',
    });
  });
  it('moves up on ArrowUp and Shift+Enter', () => {
    expect(neighbourCell(lines, { line: 5, field: 'date' }, 'ArrowUp')).toEqual({
      line: 3,
      field: 'date',
    });
    expect(neighbourCell(lines, { line: 3, field: 'date' }, 'Enter', true)).toEqual({
      line: 2,
      field: 'date',
    });
  });
  it('stops at the edges and ignores other keys', () => {
    expect(neighbourCell(lines, { line: 5, field: 'date' }, 'Enter')).toBeNull();
    expect(neighbourCell(lines, { line: 2, field: 'date' }, 'ArrowUp')).toBeNull();
    expect(neighbourCell(lines, { line: 2, field: 'date' }, 'a')).toBeNull();
    expect(neighbourCell(lines, { line: 9, field: 'date' }, 'Enter')).toBeNull();
  });
});
