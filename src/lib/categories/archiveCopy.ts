/** Wording for archiving a category, shared by the button, its tooltip and the confirmation. */
export const ARCHIVE_TOOLTIP =
  'Hides this category from lists and pickers. Its transactions keep the category and still count in graphs. You can restore it from the Archived section.';
export const RESTORE_TOOLTIP = 'Brings this category back into lists and pickers.';

export function archivedNotice(name: string): string {
  return `“${name}” archived. It is now under Archived below.`;
}
export function restoredNotice(name: string): string {
  return `“${name}” restored.`;
}
