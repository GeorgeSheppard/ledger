import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReadoutSlot } from './ReadoutSlot';

const classOf = (html: string) => /class="([^"]*)"/.exec(html)?.[1] ?? '';

describe('ReadoutSlot', () => {
  it('has the same fixed height class whether empty, short or long', () => {
    const empty = classOf(renderToStaticMarkup(<ReadoutSlot>Hover to see values.</ReadoutSlot>));
    const long = classOf(
      renderToStaticMarkup(
        <ReadoutSlot>
          {Array.from({ length: 40 }, (_, i) => `Fake account ${i} £1.00 `)}
        </ReadoutSlot>
      )
    );
    expect(empty).toBe(long);
    expect(empty).toContain('h-14');
    expect(empty).toContain('overflow-y-auto');
    expect(empty).not.toMatch(/min-h-/);
  });
});
