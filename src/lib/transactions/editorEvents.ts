/** Pure rules for pointer and keyboard events around the inline transaction editor. */

/** The part of a DOM element these rules need, so they can be tested without a DOM. */
export interface ClosestTarget {
  closest(selector: string): unknown;
}

/** Marks the editor form, which sits outside any table row when adding a new transaction. */
export const EDITOR_SELECTOR = '[data-editor]';

/**
 * Whether a press at `target` should commit and close the open editor. Presses inside the editor
 * (including the new-transaction form, which is not within a row), on rows, or in floating panels
 * and dialogs are handled elsewhere.
 */
export function shouldCommitOnPress(target: ClosestTarget | null, ignoreSelector: string): boolean {
  if (!target) return true;
  return !target.closest(`${EDITOR_SELECTOR}, [data-row-id], ${ignoreSelector}, dialog`);
}

export interface EnterKeyLike {
  key: string;
  defaultPrevented: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

/**
 * Whether Enter in an editor input should save the row. A form with several inputs and no submit
 * button does not submit on Enter by itself, so the editor does it. Enter already used by the
 * category list (picking an option) is left alone.
 */
export function shouldSubmitOnEnter(event: EnterKeyLike, tagName: string): boolean {
  return (
    event.key === 'Enter' &&
    tagName === 'INPUT' &&
    !event.defaultPrevented &&
    !event.shiftKey &&
    !event.altKey &&
    !event.isComposing
  );
}
