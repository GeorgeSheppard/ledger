import { useCallback, useMemo, useState } from 'react';
import type { Category, Transaction } from '../../../lib/domain/types';
import {
  csvImporter,
  pastedTextImporter,
  type ImportInput,
  type ImportOptions,
  type Importer,
  type ParsedImport,
} from '..';
import { buildCategoryIndex } from '../../../lib/categories/suggest';
import { buildImportPlan, withNewCategories, type ImportPlan } from '../shared/importPlan';
import {
  withFieldEdit,
  withoutFieldEdit,
  type EditableField,
  type RowEdits,
} from '../shared/rowEdits';
import { guessMapping, toTable, type ColumnMapping } from '../shared/mapping';
import {
  browserPreferenceStore,
  rememberInvert,
  rememberedInvert,
  type PreferenceStore,
} from '../shared/invertPreference';
import { useLedger, useLedgerMutation } from '../../../state/ledgerData';

/**
 * State for importing into one account: what an importer read, its column mapping, and the plan
 * derived from them. Parsing is the importers' job and matching is `shared/importPlan`; this hook
 * only wires them up, so it works the same for every importer.
 */

/** What the user pasted, kept so the day/month order can be changed without pasting again. */
export interface PastedSource {
  text: string;
  warnings: string[];
  ambiguousDates: boolean;
  dayFirst: boolean;
}

/** `existing` and `categories` are what the account page already shows, so nothing is re-read. */
export function useImport(
  accountId: number,
  existing: Transaction[],
  categories: Category[],
  /** Account name and where to remember "Invert amounts" between imports. */
  remember?: { accountName: string; store?: PreferenceStore }
) {
  const preferences = useMemo(() => remember?.store ?? browserPreferenceStore(), [remember?.store]);
  const accountName = remember?.accountName;
  const wantsInvert = useCallback(
    () => (accountName ? rememberedInvert(preferences, accountName) : false),
    [accountName, preferences]
  );
  const mutate = useLedgerMutation();
  const { transactionsByAccount } = useLedger();
  // Past transactions from every account, so a shop seen in one account is known in the others;
  // amounts are only matched within this account.
  const suggestions = useMemo(
    () => buildCategoryIndex(Object.values(transactionsByAccount).flat(), existing),
    [transactionsByAccount, existing]
  );
  const [overrides, setOverrides] = useState<RowEdits>({});
  /** Duplicate rows (by line) the user chose to import anyway. */
  const [forced, setForced] = useState<ReadonlySet<number>>(new Set());

  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [source, setSource] = useState<{ importer: Importer; input: ImportInput } | null>(null);
  const [mapping, setMappingState] = useState<ColumnMapping | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const plan: ImportPlan | null = useMemo(() => {
    if (!parsed || !mapping) return null;
    return buildImportPlan(
      parsed.table,
      mapping,
      existing,
      categories,
      suggestions,
      overrides,
      forced
    );
  }, [parsed, mapping, existing, categories, suggestions, overrides, forced]);

  const clear = useCallback(() => {
    setParsed(null);
    setSource(null);
    setMappingState(null);
    setOverrides({});
    setForced(new Set());
  }, []);

  /** Reads `input` with any importer. Sets `error` and clears the screen when nothing was read. */
  const load = useCallback(
    (importer: Importer, input: ImportInput, options?: ImportOptions, keepInvert = false) => {
      setError(null);
      try {
        const next = importer.parse(input, options);
        setParsed(next);
        setSource({ importer, input });
        setMappingState((prev) => ({
          ...next.mapping,
          invertAmounts: keepInvert && prev ? prev.invertAmounts : wantsInvert(),
        }));
        setOverrides({});
        setForced(new Set());
      } catch (e) {
        clear();
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [clear, wantsInvert]
  );

  /** Changes the mapping; switching "Invert amounts" is remembered for this account's next import. */
  const setMapping = useCallback(
    (next: ColumnMapping) => {
      setMappingState((prev) => {
        if (accountName && prev && prev.invertAmounts !== next.invertAmounts)
          rememberInvert(preferences, accountName, next.invertAmounts);
        return next;
      });
    },
    [accountName, preferences]
  );

  const loadFile = useCallback(
    async (blob: File) => {
      let text: string;
      try {
        text = await blob.text();
      } catch (e) {
        clear();
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      load(csvImporter, { name: blob.name, text });
    },
    [load, clear]
  );

  /** Reads text pasted from a bank's website. `dayFirst` overrides the detected date order. */
  const loadText = useCallback(
    (text: string, dayFirst?: boolean) =>
      load(pastedTextImporter, { name: 'Pasted text', text }, { dayFirst }, dayFirst !== undefined),
    [load]
  );

  /** Re-reads the rows with or without a header row and re-guesses the mapping. */
  const setHasHeader = useCallback(
    (hasHeader: boolean) => {
      if (!parsed) return;
      const regrouped = toTable(parsed.grid, hasHeader);
      // Pasted text drops its unreadable lines before the grid exists, so keep what it recorded.
      const table = parsed.dates ? { ...regrouped, leftOut: parsed.table.leftOut } : regrouped;
      setParsed({ ...parsed, table });
      setMappingState((prev) => ({
        ...guessMapping(table),
        invertAmounts: prev?.invertAmounts ?? false,
      }));
      setOverrides({});
      setForced(new Set());
    },
    [parsed]
  );

  const file = parsed && { name: parsed.name, table: parsed.table };
  const pasted: PastedSource | null =
    parsed?.dates && source
      ? {
          text: source.input.text,
          warnings: parsed.warnings,
          ambiguousDates: parsed.dates.ambiguous,
          dayFirst: parsed.dates.dayFirst,
        }
      : null;

  const reset = useCallback(() => {
    clear();
    setError(null);
  }, [clear]);

  /** Adds the planned rows. Resolves true once saved, false if nothing was added. */
  const confirm = useCallback(async (): Promise<boolean> => {
    if (!plan || plan.toAdd.length === 0) return false;
    setImporting(true);
    setError(null);
    try {
      await mutate(async (repository) => {
        if (plan.newCategories.length) {
          await repository.saveCategories(withNewCategories(categories, plan.newCategories));
        }
        await repository.addTransactions(accountId, plan.toAdd);
      });
      clear();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setImporting(false);
    }
  }, [accountId, plan, categories, mutate, clear]);

  return {
    file,
    mapping,
    setMapping,
    /** Sets one field of the preview row on `line`, replacing what the file said (or the guess). */
    setField: (line: number, field: EditableField, value: string) =>
      setOverrides((o) => withFieldEdit(o, line, field, value)),
    /** Drops the edit of one field, going back to the file's value. */
    resetField: (line: number, field: EditableField) =>
      setOverrides((o) => withoutFieldEdit(o, line, field)),
    setHasHeader,
    forced,
    toggleForced: (line: number) =>
      setForced((f) => {
        const next = new Set(f);
        if (!next.delete(line)) next.add(line);
        return next;
      }),
    plan,
    error,
    importing,
    pasted,
    loadFile,
    loadText,
    reset,
    confirm,
  };
}
