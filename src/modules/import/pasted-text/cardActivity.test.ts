import { describe, expect, it } from 'vitest';
import { looksLikeCardActivity, parseCardActivity } from './cardActivity';
import { parsePastedText } from './pasted';
import { pastedTextImporter } from './index';

const SAMPLE = `Select BOOKSHOP.EXAMPLE*AB1CD2EF3 555-01234567
28 Dec
BOOKSHOP.EXAMPLE*AB1CD2EF3 555-01234567
£12.50


Expand BOOKSHOP.EXAMPLE*AB1CD2EF3 555-01234567

Select GREENFIELD GROCERS LONDON
28 Dec
[GREENFIELD GROCERS LONDON](https://cards.example.com/activity/recent)
£1,066.43


Expand GREENFIELD GROCERS LONDON

Select MOCK TAILORS LTD LONDON
27 Dec
Credit

[MOCK TAILORS LTD LONDON](https://cards.example.com/activity/recent)
-£115.20


Expand MOCK TAILORS LTD LONDON

Select STREAMCO*Z99XY1234 STREAM.EXAMPLE
26 Dec
STREAMCO*Z99XY1234 STREAM.EXAMPLE
£8.99


Expand STREAMCO*Z99XY1234 STREAM.EXAMPLE`;

const resolve = (d: number, m: number, y?: number) =>
  `${y ?? 2026}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

describe('card activity paste', () => {
  it('is recognised by its Select/Expand controls only', () => {
    expect(looksLikeCardActivity(SAMPLE)).toBe(true);
    expect(looksLikeCardActivity('28 Dec Coffee £3.00')).toBe(false);
  });

  it('makes charges negative and credits positive', () => {
    const { entries } = parseCardActivity(SAMPLE, resolve);
    expect(entries.map((e) => e.amount)).toEqual([-12.5, -1066.43, 115.2, -8.99]);
  });

  it('reads the date, and uses the link text as the description', () => {
    const { entries } = parseCardActivity(SAMPLE, resolve);
    expect(entries[1]).toMatchObject({
      date: '2026-12-28',
      description: 'GREENFIELD GROCERS LONDON',
    });
    expect(entries[2]!.date).toBe('2026-12-27');
  });

  it('treats a Credit marker as money in even without a minus sign', () => {
    const text = 'Select REFUND CO\n3 Jan\nCredit\nREFUND CO\n£20.00\nExpand REFUND CO';
    expect(parseCardActivity(text, resolve).entries[0]!.amount).toBe(20);
  });

  it('falls back to the Select title and skips blocks without an amount', () => {
    const text =
      'Select ONLY TITLE\n3 Jan\n£5.00\nExpand ONLY TITLE\nSelect NO AMOUNT\n4 Jan\nExpand NO AMOUNT';
    const parsed = parseCardActivity(text, resolve);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]!.description).toBe('ONLY TITLE');
    expect(parsed.warnings[0]).toMatch(/1 entry/);
  });
});

describe('card activity through the paste importer', () => {
  it('produces money-terms rows and marks the signs as normalised', () => {
    const parsed = parsePastedText(SAMPLE, { today: '2027-01-01' });
    expect(parsed.table.rows).toEqual([
      ['2026-12-28', 'BOOKSHOP.EXAMPLE*AB1CD2EF3 555-01234567', '-12.50'],
      ['2026-12-28', 'GREENFIELD GROCERS LONDON', '-1066.43'],
      ['2026-12-27', 'MOCK TAILORS LTD LONDON', '115.20'],
      ['2026-12-26', 'STREAMCO*Z99XY1234 STREAM.EXAMPLE', '-8.99'],
    ]);
    expect(parsed.signsNormalised).toBe(true);
    expect(parsed.mapping.invertAmounts).toBe(false);
  });

  it('passes signsNormalised on so a remembered per-account invert is not applied', () => {
    const out = pastedTextImporter.parse({ name: 'Pasted text', text: SAMPLE });
    expect(out.signsNormalised).toBe(true);
  });
});
