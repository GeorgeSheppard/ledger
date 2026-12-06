import { describe, expect, it } from 'vitest';
import { ARCHIVE_TOOLTIP, archivedNotice, restoredNotice } from './archiveCopy';

describe('archive copy', () => {
  it('explains that history is kept', () => {
    expect(ARCHIVE_TOOLTIP).toMatch(/still count in graphs/);
  });
  it('names the category in notices', () => {
    expect(archivedNotice('Gym')).toContain('“Gym”');
    expect(restoredNotice('Gym')).toContain('“Gym”');
  });
});
