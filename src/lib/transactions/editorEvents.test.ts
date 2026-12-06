import { describe, expect, it } from 'vitest';
import { shouldCommitOnPress, shouldSubmitOnEnter, type ClosestTarget } from './editorEvents';

/** A fake element that matches when any of its `inside` selectors appears in the queried one. */
const inside = (...parts: string[]): ClosestTarget => ({
  closest: (selector) => (parts.some((p) => selector.includes(p)) ? {} : null),
});
const nowhere: ClosestTarget = { closest: () => null };
const floating = '[data-floating]';

describe('shouldCommitOnPress', () => {
  it('commits when the press lands outside everything', () => {
    expect(shouldCommitOnPress(nowhere, floating)).toBe(true);
    expect(shouldCommitOnPress(null, floating)).toBe(true);
  });

  it('does not commit when pressing inside the new-transaction form (e.g. the amount)', () => {
    expect(shouldCommitOnPress(inside('[data-editor]'), floating)).toBe(false);
  });

  it('leaves rows, floating panels and dialogs to handle themselves', () => {
    expect(shouldCommitOnPress(inside('[data-row-id]'), floating)).toBe(false);
    expect(shouldCommitOnPress(inside(floating), floating)).toBe(false);
    expect(shouldCommitOnPress(inside('dialog'), floating)).toBe(false);
  });
});

describe('shouldSubmitOnEnter', () => {
  const enter = { key: 'Enter', defaultPrevented: false, shiftKey: false, altKey: false };

  it('submits on a plain Enter in an input', () => {
    expect(shouldSubmitOnEnter(enter, 'INPUT')).toBe(true);
  });

  it('ignores other keys, other elements and Enter someone else handled', () => {
    expect(shouldSubmitOnEnter({ ...enter, key: 'a' }, 'INPUT')).toBe(false);
    expect(shouldSubmitOnEnter(enter, 'BUTTON')).toBe(false);
    expect(shouldSubmitOnEnter({ ...enter, defaultPrevented: true }, 'INPUT')).toBe(false);
    expect(shouldSubmitOnEnter({ ...enter, shiftKey: true }, 'INPUT')).toBe(false);
    expect(shouldSubmitOnEnter({ ...enter, isComposing: true }, 'INPUT')).toBe(false);
  });
});
