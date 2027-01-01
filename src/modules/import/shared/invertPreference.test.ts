import { describe, expect, it } from 'vitest';
import { rememberInvert, rememberedInvert, type PreferenceStore } from './invertPreference';

const fakeStore = (): PreferenceStore => {
  const values = new Map<string, string>();
  return {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => void values.set(k, v),
    removeItem: (k) => void values.delete(k),
  };
};

describe('invert preference', () => {
  it('defaults to not inverted', () => {
    expect(rememberedInvert(fakeStore(), 'Harbour Visa')).toBe(false);
  });

  it('remembers per account, ignoring case and spacing', () => {
    const store = fakeStore();
    rememberInvert(store, 'Harbour Visa', true);
    expect(rememberedInvert(store, ' harbour visa ')).toBe(true);
    expect(rememberedInvert(store, 'Everyday Current')).toBe(false);
  });

  it('forgets when turned off', () => {
    const store = fakeStore();
    rememberInvert(store, 'Harbour Visa', true);
    rememberInvert(store, 'Harbour Visa', false);
    expect(rememberedInvert(store, 'Harbour Visa')).toBe(false);
  });

  it('survives a store that throws', () => {
    const broken: PreferenceStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => rememberInvert(broken, 'A', true)).not.toThrow();
    expect(rememberedInvert(broken, 'A')).toBe(false);
  });
});
