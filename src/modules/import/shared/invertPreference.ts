/**
 * Remembers, per account, whether its imports need "Invert amounts" (credit card statements
 * usually list spending as positive). It is a convenience kept in the browser, not ledger data:
 * the sheet itself only ever holds the amounts after inversion.
 */

/** The subset of `Storage` used here, so tests can pass a plain object. */
export interface PreferenceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'ledger.import.invert.';

const keyFor = (accountName: string) => KEY_PREFIX + accountName.trim().toLowerCase();

/** Whether imports into this account were last inverted. False when nothing was remembered. */
export function rememberedInvert(store: PreferenceStore, accountName: string): boolean {
  try {
    return store.getItem(keyFor(accountName)) === 'true';
  } catch {
    return false;
  }
}

/** Remembers the choice; turning it off forgets it rather than storing `false`. */
export function rememberInvert(
  store: PreferenceStore,
  accountName: string,
  inverted: boolean
): void {
  try {
    if (inverted) store.setItem(keyFor(accountName), 'true');
    else store.removeItem(keyFor(accountName));
  } catch {
    // Storage blocked or full: the choice just is not remembered.
  }
}

/** `localStorage` when the browser allows it, otherwise a stand-in that lives for this visit. */
export function browserPreferenceStore(): PreferenceStore {
  try {
    const probe = '__ledger_probe__';
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    const values = new Map<string, string>();
    return {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => void values.set(k, v),
      removeItem: (k) => void values.delete(k),
    };
  }
}
