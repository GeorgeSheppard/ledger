import { defaultRangeExtractor, useWindowVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  activeCategories,
  addCategory,
  categoriesForAccount,
} from '../../lib/categories/categories';
import type { Account, Category, Transaction } from '../../lib/domain/types';
import { formatAmount } from '../../lib/transactions/amount';
import { formatMonth, todayIso } from '../../lib/transactions/dates';
import {
  flattenGroups,
  groupByMonth,
  selectionAfterDelete,
  type ListItem,
} from '../../lib/transactions/display';
import { duplicateBatches, duplicateLabel, rowsByAccount } from '../../lib/transactions/duplicate';
import { transactionKey } from '../../lib/transactions/duplicates';
import {
  draftFromTransaction,
  emptyDraft,
  isDraftDirty,
  validateDraft,
  type DraftErrors,
  type DraftField,
  type TransactionDraft,
} from '../../lib/transactions/draft';
import {
  categoriesInUse,
  countFilters,
  defaultSort,
  filterTransactions,
  hasFilters,
  isDefaultSort,
  nextSort,
  noFilters,
  sortTransactions,
  type Sort,
  type SortKey,
  type TransactionFilters,
} from '../../lib/transactions/filters';
import {
  checkboxSelection,
  clickSelection,
  contextTargetIds,
  moveSelection,
  noSelection,
  pruneSelection,
  selectAll,
  selectOnly,
  type ClickModifiers,
  type Selection,
} from '../../lib/transactions/selection';
import { cashFlowTotals, moneyOfRow } from '../../lib/transactions/summary';
import { useLedger } from '../../state/ledgerData';
import { useShortcut } from '../../state/shortcuts';
import { ActionButton } from '../../ui/ActionButton';
import { cn } from '../../ui/cn';
import { Kbd } from '../../ui/Kbd';
import { ContextMenu, type ContextMenuState } from '../../ui/ContextMenu';
import type { MenuItem } from '../../ui/Menu';
import { shouldCommitOnPress } from '../../lib/transactions/editorEvents';
import { FLOATING_SELECTOR } from '../../ui/FloatingPanel';
import { FunnelIcon, Popover } from '../../ui/Popover';
import { BalanceAdjustmentDialog } from './BalanceAdjustmentDialog';
import { TransactionEditor } from './TransactionEditor';
import {
  AmountFilter,
  CategoryFilter,
  DateFilter,
  AccountFilter,
  NoteFilter,
  TransactionFilterPanel,
} from './TransactionFilterPanel';
import { TransactionRow } from './TransactionRow';
import {
  COLUMN_ALIGN,
  COLUMN_ORDER,
  EDIT_ORDER,
  type TransactionColumn,
} from '../../lib/transactions/columns';
import { buildCategoryIndex } from '../../lib/categories/suggest';
import { AUTOFILL_MIN_CONFIDENCE } from '../../lib/categories/suggestConfig';
import {
  applyAutofill,
  freshAutofill,
  type AutofillState,
  type Suggest,
} from '../../lib/transactions/autofill';
import { MONTH_HEIGHT, ROW_HEIGHT, TRANSACTION_GRID, TRANSACTION_GRID_STYLE } from './rowStyles';
import { useAccountActions } from './useAccountsData';

interface TransactionTableProps {
  /** The account these transactions belong to, or null when `transactions` mix several. */
  account: Account | null;
  /** Every account, to name and filter by when the list mixes them. */
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  /** Ids that are not income or spending (see `useCashFlowExclusions`); left out of the summary. */
  excluded?: ReadonlySet<string>;
  /** Turns the table's shortcuts off, e.g. while a dialog is open over it. */
  paused?: boolean;
  /** Filters to open with, e.g. from a graph's "view transactions" link. The panel opens too. */
  initialFilters?: TransactionFilters;
}

type Mode = { kind: 'browse' } | { kind: 'edit'; id: string } | { kind: 'new' };

interface Editing {
  draft: TransactionDraft;
  original: TransactionDraft;
  errors: DraftErrors;
  focusField: DraftField;
  focusKey: number;
  autofill: AutofillState;
}

const COLUMN_LABELS: Record<TransactionColumn, { label: string }> = {
  date: { label: 'Date' },
  note: { label: 'Note' },
  amount: { label: 'Amount' },
  total: { label: 'Total' },
  category: { label: 'Category' },
};
const COLUMNS: { key: SortKey; label: string; align: 'left' | 'right' }[] = COLUMN_ORDER.map(
  (key) => ({
    key,
    ...COLUMN_LABELS[key],
    align: COLUMN_ALIGN[key],
  })
);

/** Height of what sticks above the list: the app's top bar (published by the AppShell), then our own toolbar and column headings. */
function stickyHeight(): number {
  const style = getComputedStyle(document.documentElement);
  return ['--ledger-bar-height', '--ledger-toolbar-height', '--ledger-columns-height']
    .map((name) => parseFloat(style.getPropertyValue(name)) || 0)
    .reduce((sum, h) => sum + h, 0);
}

/**
 * The account's transactions, newest first and grouped by month until a column is sorted.
 * A click on a cell edits it. A checkbox at the left of each row (shown on hover) selects it, and
 * Shift+clicking another checkbox selects the range. Ctrl/⌘+click and Shift+click on a cell also extend the selection, J/K or the arrow keys move it, Shift+A selects everything
 * shown and Delete removes the selection. The search box and filter panel narrow the list; the menu
 * at the end of each row has the common "show me…" actions.
 *
 * Only the rows near the viewport are in the DOM (see `useWindowVirtualizer`), so a sheet with tens of
 * thousands of rows costs the same to show as one with fifty. Render with `key={account.id}` so
 * switching accounts starts fresh.
 */
export function TransactionTable({
  account,
  accounts,
  transactions,
  categories,
  excluded,
  paused = false,
  initialFilters,
}: TransactionTableProps) {
  const actions = useAccountActions();
  const { transactionsByAccount } = useLedger();
  const [adjusting, setAdjusting] = useState(false);
  const [mode, setMode] = useState<Mode>({ kind: 'browse' });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [chosen, setSelection] = useState<Selection>(noSelection);
  const [openFilter, setOpenFilter] = useState<SortKey | null>(null);
  const [focusSearch, setFocusSearch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [filters, setFilters] = useState<TransactionFilters>(initialFilters ?? noFilters);
  const [sort, setSort] = useState<Sort | null>(null);
  const [panelOpen, setPanelOpen] = useState(
    () => initialFilters !== undefined && hasFilters(initialFilters)
  );
  const mixed = account === null;
  const accountNames = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const wide = useMediaQuery('(min-width: 768px)');

  const shown = useMemo(
    () => sortTransactions(filterTransactions(transactions, filters), sort ?? defaultSort),
    [transactions, filters, sort]
  );
  const grouped = sort === null;
  const groups = useMemo(() => {
    if (!grouped) return [];
    return groupByMonth(shown, (t) => moneyOfRow(t, excluded));
  }, [grouped, shown, excluded]);
  const shownIds = useMemo(() => shown.map((t) => t.id), [shown]);
  const categoryNames = useMemo(() => categoriesInUse(transactions), [transactions]);
  const filtered = hasFilters(filters);
  const filteredTotals = useMemo(() => cashFlowTotals(shown, excluded), [shown, excluded]);

  // Rows that were deleted or filtered out leave the selection.
  const selection = useMemo(() => pruneSelection(chosen, shownIds), [chosen, shownIds]);
  const selectedSet = useMemo(() => new Set(selection.ids), [selection.ids]);
  const selectedRows = useMemo(
    () => shown.filter((t) => selectedSet.has(t.id)),
    [shown, selectedSet]
  );
  const editingRow = mode.kind === 'edit' ? mode.id : null;
  const isEditing = mode.kind !== 'browse';
  const busy = isEditing || saving || paused || adjusting;
  const browsing = !isEditing && !paused && !adjusting;

  const mobile = useMediaQuery('(max-width: 767px)');
  const items = useMemo<ListItem[]>(
    () =>
      grouped ? flattenGroups(groups) : shown.map((transaction) => ({ kind: 'row', transaction })),
    [grouped, groups, shown]
  );
  const editingIndex = useMemo(
    () =>
      editingRow === null
        ? -1
        : items.findIndex((item) => item.kind === 'row' && item.transaction.id === editingRow),
    [items, editingRow]
  );
  const listRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  // The column headings stick under the toolbar, whose height varies (it wraps on phones), so both
  // heights are published for the sticky offsets and for scrolling rows into view.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const watch: [HTMLElement | null, string][] = [
      [toolbarRef.current, '--ledger-toolbar-height'],
      [columnsRef.current, '--ledger-columns-height'],
    ];
    const observers = watch.flatMap(([element, name]) => {
      if (!element) return [];
      const publish = () =>
        root.style.setProperty(name, `${element.getBoundingClientRect().height}px`);
      publish();
      const observer = new ResizeObserver(publish);
      observer.observe(element);
      return [observer];
    });
    return () => {
      observers.forEach((o) => o.disconnect());
      root.style.removeProperty('--ledger-toolbar-height');
      root.style.removeProperty('--ledger-columns-height');
    };
  }, []);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    setScrollMargin(listRef.current?.offsetTop ?? 0);
  }, []);
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: (index) => {
      const item = items[index];
      if (item?.kind === 'month') return MONTH_HEIGHT;
      if (item?.transaction.id === editingRow) return EDITOR_ESTIMATE;
      return mobile ? ROW_HEIGHT.mobile : ROW_HEIGHT.desktop;
    },
    getItemKey: (index) => {
      const item = items[index];
      return item ? (item.kind === 'month' ? `month-${item.key}` : item.transaction.id) : index;
    },
    overscan: 8,
    scrollMargin,
    // Rows scrolled into view stop below everything that sticks.
    scrollPaddingStart: stickyHeight(),
    // The row being edited stays rendered even when scrolled out of the window, so it keeps focus.
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      return editingIndex === -1 || indexes.includes(editingIndex)
        ? indexes
        : [...indexes, editingIndex].sort((a, b) => a - b);
    },
  });
  // Row sizes depend on the viewport and on which row is open, so they are measured again then.
  useEffect(() => virtualizer.measure(), [virtualizer, mobile, editingRow]);
  const reveal = (index: number) => virtualizer.scrollToIndex(index, { align: 'auto' });

  // Keyboard moves and new rows scroll the selection into view. Selecting from the mouse or
  // selecting everything must not move the page, so those leave `revealKey` alone.
  const [revealKey, setRevealKey] = useState(0);
  const cursor = selection.ids.at(-1);
  const latest = useRef({ items, cursor, reveal });
  useEffect(() => {
    latest.current = { items, cursor, reveal };
  });
  useEffect(() => {
    if (revealKey === 0) return;
    const { items: current, cursor: id, reveal: scroll } = latest.current;
    if (!id) return;
    const index = current.findIndex((item) => item.kind === 'row' && item.transaction.id === id);
    if (index !== -1) scroll(index);
  }, [revealKey]);
  const selectAndReveal = (next: Selection) => {
    setSelection(next);
    setRevealKey((k) => k + 1);
  };

  const beginEditing = (draft: TransactionDraft, focusField: DraftField) =>
    setEditing({
      draft,
      original: draft,
      errors: {},
      focusField,
      focusKey: 0,
      autofill: freshAutofill,
    });

  const stopEditing = () => {
    setEditing(null);
    setMode({ kind: 'browse' });
    setWriteError(null);
  };

  const cancel = () => {
    if (isEditing) stopEditing();
    else setSelection(noSelection);
  };

  /** Validates and writes the open editor. Resolves to whether the row was saved. */
  const save = async (): Promise<boolean> => {
    if (!editing || saving) return false;
    const result = validateDraft(editing.draft);
    if (!result.ok) {
      const first = EDIT_ORDER.find((f) => result.errors[f]);
      setEditing({
        ...editing,
        errors: result.errors,
        focusField: first ?? editing.focusField,
        focusKey: editing.focusKey + 1,
      });
      return false;
    }
    setSaving(true);
    setWriteError(null);
    try {
      if (mode.kind === 'new') {
        if (!account) throw new Error('Pick an account to add a transaction to.');
        const added = await actions.addTransaction(account.id, result.input);
        selectAndReveal(selectOnly(added?.id ?? null));
      } else if (mode.kind === 'edit') {
        const existing = transactions.find((t) => t.id === mode.id);
        if (!existing) throw new Error('This transaction no longer exists.');
        await actions.updateTransaction(existing.accountId, existing.row, result.input);
      }
      stopEditing();
      return true;
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Clicking away from the editor keeps what was typed when it is valid, else leaves it open. */
  const commit = async () => {
    if (!editing || saving) return;
    if (!isDraftDirty(editing.draft, editing.original)) stopEditing();
    else await save();
  };
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => {
    if (!editing || paused) return;
    const away = (event: PointerEvent) => {
      // Rows, menus and the editor itself (including the new-transaction form) handle themselves.
      if (!shouldCommitOnPress(event.target as HTMLElement, FLOATING_SELECTOR)) return;
      void commitRef.current();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [editing === null, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const openNow = (transaction: Transaction, field: DraftField) => {
    setSelection(selectOnly(transaction.id));
    setMode({ kind: 'edit', id: transaction.id });
    beginEditing(draftFromTransaction(transaction), field);
  };

  const open = async (transaction: Transaction, field: DraftField) => {
    if (saving || editingRow === transaction.id) return;
    if (editing && isDraftDirty(editing.draft, editing.original)) {
      // Save the row being left. Only an edit that kept its date leaves the other rows where
      // they were, so only then can we carry on into the row that was clicked.
      const samePlace = mode.kind === 'edit' && editing.draft.date === editing.original.date;
      if (!(await save()) || !samePlace) return;
    }
    openNow(transaction, field);
  };

  const startNew = () => {
    if (mixed) return;
    setMode({ kind: 'new' });
    beginEditing(emptyDraft(todayIso()), 'date');
  };

  const editSelected = () => {
    const [only, ...rest] = selectedRows;
    if (only && rest.length === 0) openNow(only, 'category');
  };

  const select = (transaction: Transaction, modifiers: ClickModifiers) => {
    if (saving) return;
    const apply = () => setSelection((s) => clickSelection(s, shownIds, transaction.id, modifiers));
    if (!isEditing) return apply();
    // Selecting while a row is open closes it first (keeping valid changes).
    void commit().then(apply);
  };

  const activate = (transaction: Transaction, field: DraftField, modifiers: ClickModifiers) => {
    if (modifiers.toggle || modifiers.range) return select(transaction, modifiers);
    // A plain click on a cell edits it straight away; selecting is the checkbox's job.
    void open(transaction, field);
  };

  const toggleRow = (transaction: Transaction, range: boolean) => {
    if (saving) return;
    const apply = () =>
      setSelection((s) => checkboxSelection(s, shownIds, transaction.id, { range }));
    if (!isEditing) return apply();
    void commit().then(apply);
  };

  const sortBy = (key: SortKey) => setSort((current) => nextSort(current, key));

  const remove = async (rows: Transaction[] = selectedRows) => {
    if (rows.length === 0 || saving) return;
    setSaving(true);
    setWriteError(null);
    try {
      const only = rows.length === 1 ? rows[0] : undefined;
      const next = only ? selectionAfterDelete(transactions, only) : null;
      // Rows are numbered within their own account, so each account is deleted from separately.
      for (const [accountId, accountRows] of rowsByAccount(rows))
        await actions.deleteTransactions(accountId, accountRows);
      // After deleting one row, keep going from the row that took its place.
      // Deleting rows outside the selection (a right-click elsewhere) leaves the selection alone.
      if (rows.some((t) => selectedSet.has(t.id))) setSelection(selectOnly(next));
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const duplicateRow = async (transaction: Transaction) => {
    setWriteError(null);
    try {
      const { date, category, amount, note } = transaction;
      const added = await actions.addTransaction(transaction.accountId, {
        date,
        category,
        amount,
        note,
      });
      selectAndReveal(selectOnly(added?.id ?? null));
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : String(error));
    }
  };

  /** Copies the rows a month later, one undoable step per account. */
  const duplicateRows = async (rows: Transaction[]) => {
    if (rows.length === 0 || saving) return;
    setSaving(true);
    setWriteError(null);
    try {
      const added: string[] = [];
      for (const { accountId, inputs } of duplicateBatches(rows))
        for (const t of await actions.addTransactions(
          accountId,
          inputs,
          duplicateLabel(rows.length)
        ))
          added.push(t.id);
      selectAndReveal({ ids: added, anchor: added[0] ?? null });
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  /** Flips the sign of the rows, for a file that was imported with spending the wrong way round. */
  const invertRows = async (rows: Transaction[]) => {
    if (rows.length === 0 || saving) return;
    setSaving(true);
    setWriteError(null);
    try {
      for (const [accountId, accountRows] of rowsByAccount(rows))
        await actions.invertTransactions(accountId, accountRows);
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const showOnly = (patch: Partial<TransactionFilters>) => {
    setFilters({ ...noFilters, ...patch });
    setPanelOpen(true);
  };

  const menuFor = (t: Transaction): MenuItem[] => [
    {
      label: 'Find duplicates of this',
      onSelect: () => showOnly({ twinsOf: transactionKey(t) }),
    },
    {
      label: 'Find all duplicate transactions',
      onSelect: () => showOnly({ duplicatesOnly: true }),
    },
    {
      label: t.category ? `Show only ${t.category}` : 'Show only uncategorised',
      onSelect: () => showOnly({ categories: [t.category] }),
      separated: true,
    },
    {
      label: `Show only ${formatAmount(Math.abs(t.amount))} ${t.amount < 0 ? 'out' : 'in'}`,
      onSelect: () => showOnly({ exact: Math.abs(t.amount), sign: t.amount < 0 ? 'out' : 'in' }),
    },
    {
      label: 'Show only this note',
      disabled: !t.note,
      onSelect: () => showOnly({ search: t.note }),
    },
    {
      label: 'Show only this month',
      onSelect: () =>
        showOnly({ from: `${t.date.slice(0, 7)}-01`, to: `${t.date.slice(0, 7)}-31` }),
    },
    {
      label: 'Duplicate this transaction',
      disabled: busy,
      onSelect: () => void duplicateRow(t),
      separated: true,
    },
    {
      label: 'Invert amount',
      disabled: busy || t.amount === 0,
      onSelect: () => void invertRows([t]),
    },
    {
      label: 'Delete 1 transaction',
      danger: true,
      disabled: busy,
      onSelect: () => void remove([t]),
    },
  ];

  const [contextAt, setContextAt] = useState<{ x: number; y: number; ids: string[] } | null>(null);
  const closeContextMenu = useCallback(() => setContextAt(null), []);

  /**
   * Right-click: a row in the selection acts on the whole selection; any other row acts alone.
   * Either way the selection and the keyboard cursor stay as they were.
   */
  const openContextMenu = (transaction: Transaction, x: number, y: number) => {
    if (saving) return;
    const ids = contextTargetIds(selection.ids, transaction.id);
    const show = () => setContextAt({ x, y, ids });
    if (isEditing) void commit().then(show);
    else show();
  };

  // Built at render time so the items see the current busy state.
  const contextMenu: ContextMenuState | null = (() => {
    if (!contextAt) return null;
    const rows = shown.filter((t) => contextAt.ids.includes(t.id));
    const [only, ...rest] = rows;
    if (!only) return null;
    if (rest.length === 0)
      return { x: contextAt.x, y: contextAt.y, label: 'Transaction actions', items: menuFor(only) };
    const count = rows.length;
    return {
      x: contextAt.x,
      y: contextAt.y,
      label: `Actions for ${count} transactions`,
      items: [
        {
          label: `Duplicate ${count} transactions to next month`,
          disabled: busy,
          onSelect: () => void duplicateRows(rows),
        },
        {
          label: `Invert ${count} amounts`,
          disabled: busy,
          onSelect: () => void invertRows(rows),
        },
        {
          label: `Delete ${count} transactions`,
          danger: true,
          disabled: busy,
          separated: true,
          onSelect: () => void remove(rows),
        },
      ],
    };
  })();

  const offeredCategories = useMemo(
    () => (account ? categoriesForAccount(categories, account.name) : activeCategories(categories)),
    [categories, account]
  );

  // The same suggestion rules import uses: past transactions from every account, amounts matched
  // within this account (or, in the mixed list, not at all).
  const categoryIndex = useMemo(
    () =>
      buildCategoryIndex(Object.values(transactionsByAccount).flat(), account ? transactions : []),
    [transactionsByAccount, account, transactions]
  );
  const suggestCategory: Suggest = (note, amount) => {
    const name = categoryIndex.suggest(note, amount, AUTOFILL_MIN_CONFIDENCE);
    return name !== undefined && offeredCategories.some((c) => c.name === name) ? name : undefined;
  };

  const createCategory = async (name: string) => {
    await actions.saveCategories(addCategory(categories, name));
  };

  const moveEditing = (delta: 1 | -1, field: DraftField) => {
    if (mode.kind !== 'edit') return;
    const at = shown.findIndex((t) => t.id === mode.id);
    const next = shown[at + delta];
    if (at !== -1 && next) {
      void open(next, field).then(() => setRevealKey((k) => k + 1));
    }
  };

  const move = (delta: number) => selectAndReveal(moveSelection(selection, shownIds, delta));
  useShortcut('transactions.down', () => move(1), browsing);
  useShortcut('transactions.up', () => move(-1), browsing);
  useShortcut('transactions.arrowDown', () => move(1), browsing);
  useShortcut('transactions.arrowUp', () => move(-1), browsing);
  useShortcut(
    'transactions.selectAll',
    () => setSelection(selectAll(shownIds)),
    browsing && shown.length > 0
  );
  useShortcut('transactions.edit', editSelected, browsing && selectedRows.length === 1);
  useShortcut('transactions.cancel', cancel, browsing && selection.ids.length > 0);
  useShortcut(
    'transactions.deleteBackspace',
    () => void remove(),
    browsing && selectedRows.length > 0
  );
  useShortcut(
    'transactions.search',
    () => {
      // Wide screens search from the Note column's popover, small ones from the filter panel.
      if (wide) setOpenFilter('note');
      else {
        setPanelOpen(true);
        setFocusSearch(true);
      }
    },
    !paused && !adjusting
  );

  // There are no Save/Cancel buttons: edits are live and Ctrl+Z reverts them. Escape closes the
  // row, keeping the changes when they are valid and dropping them when they are not.
  const finishEditing = () => {
    if (!editing || saving) return;
    if (isDraftDirty(editing.draft, editing.original) && validateDraft(editing.draft).ok)
      void save();
    else stopEditing();
  };
  useShortcut('transactions.cancel', finishEditing, isEditing && !paused);
  useShortcut('transactions.save', () => void save(), isEditing && !paused);

  const changeDraft = (next: TransactionDraft) => {
    if (!editing) return;
    const result = applyAutofill(editing.draft, next, editing.autofill, suggestCategory);
    setEditing({ ...editing, draft: result.draft, autofill: result.state });
  };

  const editor = editing && (
    <TransactionEditor
      draft={editing.draft}
      errors={editing.errors}
      categories={offeredCategories}
      allCategories={categories}
      isNew={mode.kind === 'new'}
      total={
        editingRow && !mixed ? transactions.find((t) => t.id === editingRow)?.total : undefined
      }
      focusField={editing.focusField}
      focusKey={editing.focusKey}
      suggestedCategory={editing.autofill.suggested}
      onChange={changeDraft}
      onSave={() => void save()}
      onCreateCategory={createCategory}
      onMoveRow={mode.kind === 'edit' ? moveEditing : undefined}
    />
  );

  const renderItem = ({ index, start, size }: { index: number; start: number; size: number }) => {
    const item = items[index];
    if (!item) return null;
    const style = {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      transform: `translateY(${start - scrollMargin}px)`,
    } as const;
    if (item.kind === 'month')
      return (
        <div
          key={`month-${item.key}`}
          role="presentation"
          className="flex items-end justify-between bg-canvas px-3 pb-2 text-sm"
          style={{ ...style, height: MONTH_HEIGHT }}
        >
          <span className="flex items-center gap-2 font-bold before:size-2 before:rounded-full before:bg-accent">
            {formatMonth(item.key)}
          </span>
          <span className="flex gap-3 text-xs text-muted tabular-nums">
            {item.moneyIn > 0 && (
              <span className="text-positive">{formatAmount(item.moneyIn, { signed: true })}</span>
            )}
            {item.moneyOut < 0 && <span>{formatAmount(item.moneyOut)}</span>}
          </span>
        </div>
      );
    const { transaction } = item;
    if (editingRow === transaction.id)
      return (
        <div
          key={transaction.id}
          ref={virtualizer.measureElement}
          data-index={index}
          data-row-id={transaction.id}
          style={style}
        >
          {editor}
        </div>
      );
    return (
      <div key={transaction.id} style={{ ...style, height: size }}>
        <TransactionRow
          transaction={transaction}
          categories={categories}
          selected={selectedSet.has(transaction.id)}
          onActivate={activate}
          onToggle={toggleRow}
          onContextMenu={openContextMenu}
          selecting={selection.ids.length > 0}
          menuItems={menuFor(transaction)}
          accountName={mixed ? accountNames.get(transaction.accountId) : undefined}
        />
      </div>
    );
  };

  const setFilter = (patch: Partial<TransactionFilters>) => setFilters({ ...filters, ...patch });
  const filterFor = (key: SortKey) => {
    const panel = {
      date: <DateFilter filters={filters} set={setFilter} />,
      category: (
        <CategoryFilter
          filters={filters}
          set={setFilter}
          categoryNames={categoryNames}
          categories={categories}
        />
      ),
      note: <NoteFilter filters={filters} set={setFilter} />,
      amount: <AmountFilter filters={filters} set={setFilter} />,
      total: mixed ? <AccountFilter filters={filters} set={setFilter} accounts={accounts} /> : null,
    }[key];
    if (!panel) return null;
    const active = {
      date: filters.from !== null || filters.to !== null,
      category: filters.categories.length > 0,
      note: filters.search.trim() !== '' || filters.duplicatesOnly || filters.twinsOf !== null,
      amount:
        filters.sign !== 'any' ||
        filters.min !== null ||
        filters.max !== null ||
        filters.exact !== null,
      total: filters.accounts.length > 0,
    }[key];
    return (
      <Popover
        label={`Filter by ${key === 'total' ? 'account' : key}`}
        open={openFilter === key}
        onOpenChange={(open) => setOpenFilter(open ? key : null)}
        active={active}
        alignRight={key === 'amount'}
        panel={panel}
      >
        <FunnelIcon />
      </Popover>
    );
  };

  const filterCount = countFilters(filters);

  return (
    <section
      className="flex min-w-0 flex-col"
      aria-label={`${account?.name ?? 'All'} transactions`}
    >
      {contextMenu && <ContextMenu menu={contextMenu} onClose={closeContextMenu} />}
      {/* Stays in view below the app's top bar, so New and Delete are reachable while scrolled. */}
      <div
        ref={toolbarRef}
        className="sticky top-[var(--ledger-bar-height,0px)] z-20 -mx-1 mb-3 flex flex-wrap items-center gap-2 bg-canvas px-1 py-2"
      >
        {!mixed && (
          <ActionButton
            shortcut="transactions.new"
            variant="primary"
            disabled={busy}
            onAction={startNew}
          >
            New transaction
          </ActionButton>
        )}
        <ActionButton
          variant="secondary"
          disabled={busy || accounts.length === 0}
          title="Set an account to the balance it really has, e.g. after interest"
          onAction={() => setAdjusting(true)}
        >
          Balance adjustment
        </ActionButton>
        <ActionButton
          className="md:hidden"
          variant={panelOpen ? 'primary' : 'secondary'}
          aria-expanded={panelOpen}
          onAction={() => {
            setFocusSearch(false);
            setPanelOpen((o) => !o);
          }}
        >
          Filters{filterCount > 0 ? ` (${filterCount})` : ''}
        </ActionButton>
        {selectedRows.length > 0 && (
          <span className="ml-auto inline-flex items-center gap-3 text-sm text-muted">
            {selection.ids.length.toLocaleString()} selected
            {selection.ids.length < shown.length && (
              <button
                type="button"
                className="cursor-pointer underline hover:text-fg disabled:cursor-default disabled:no-underline disabled:opacity-50"
                disabled={!browsing}
                onClick={() => setSelection(selectAll(shownIds))}
              >
                Select all
              </button>
            )}
            <button
              type="button"
              className="cursor-pointer underline hover:text-fg"
              onClick={() => setSelection(noSelection)}
            >
              Clear
            </button>
            <ActionButton
              shortcut="transactions.delete"
              hideHint
              variant="danger"
              disabled={!browsing || saving}
              onAction={() => void remove()}
            >
              {selectedRows.length > 1 ? `Delete ${selectedRows.length}` : 'Delete'}
            </ActionButton>
          </span>
        )}
      </div>

      {adjusting && (
        <BalanceAdjustmentDialog
          accounts={accounts}
          transactionsByAccount={transactionsByAccount}
          initialAccountId={account?.id}
          onClose={() => setAdjusting(false)}
        />
      )}

      {panelOpen && !wide && (
        <TransactionFilterPanel
          filters={filters}
          onChange={setFilters}
          categoryNames={categoryNames}
          categories={categories}
          accounts={mixed ? accounts : undefined}
          sort={sort ?? defaultSort}
          onSortChange={(next) => setSort(isDefaultSort(next) ? null : next)}
          autoFocusSearch={focusSearch}
        />
      )}

      {filtered && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span>
            Showing {shown.length} of {transactions.length}
          </span>
          {filteredTotals.moneyIn > 0 && (
            <span className="text-positive tabular-nums">
              {formatAmount(filteredTotals.moneyIn, { signed: true })}
            </span>
          )}
          {filteredTotals.moneyOut < 0 && (
            <span className="tabular-nums">{formatAmount(filteredTotals.moneyOut)}</span>
          )}
          {filteredTotals.leftOut > 0 && (
            <span>
              {filteredTotals.leftOut.toLocaleString()} transfer or excluded{' '}
              {filteredTotals.leftOut === 1 ? 'row' : 'rows'} not counted
            </span>
          )}
          <button
            type="button"
            className="cursor-pointer underline hover:text-fg"
            onClick={() => setFilters(noFilters)}
          >
            Reset filters
          </button>
        </p>
      )}

      {writeError && (
        <p className="mb-3 rounded-lg bg-negative/10 px-3 py-2 text-sm text-negative" role="alert">
          Could not save: {writeError}
        </p>
      )}

      <div
        className={cn(
          TRANSACTION_GRID,
          'sticky top-[calc(var(--ledger-bar-height,0px)+var(--ledger-toolbar-height,0px))] z-10 bg-canvas',
          'border-y-2 border-t-rule border-b-rule py-2 text-xs font-bold tracking-wide text-fg uppercase max-md:hidden'
        )}
        ref={columnsRef}
        style={TRANSACTION_GRID_STYLE}
        role="row"
      >
        {COLUMNS.map((column) => {
          const active = sort?.key === column.key;
          const isAccount = mixed && column.key === 'total';
          return (
            <span
              key={column.key}
              role="columnheader"
              aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
              className={cn(
                'inline-flex items-center gap-1',
                column.align === 'right' && 'justify-end'
              )}
            >
              {isAccount ? (
                'Account'
              ) : (
                <button
                  type="button"
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 uppercase hover:text-fg',
                    active && 'text-fg'
                  )}
                  onClick={() => sortBy(column.key)}
                >
                  {column.label}
                  <span
                    aria-hidden="true"
                    className={cn('text-[0.625rem]', !active && 'opacity-40')}
                  >
                    {!active ? '⇅' : sort.direction === 'asc' ? '▲' : '▼'}
                  </span>
                </button>
              )}
              {filterFor(column.key)}
            </span>
          );
        })}
        <span role="columnheader" aria-hidden="true" />
      </div>

      <div className="flex flex-col pt-2" role="rowgroup">
        {mode.kind === 'new' && editor}
        {transactions.length === 0 && mode.kind !== 'new' && (
          <div className="flex flex-col items-center gap-1 px-4 py-8 text-center text-muted">
            <p>No transactions in {account ? account.name : 'these accounts'} yet.</p>
            {!mixed && (
              <p className="inline-flex items-center gap-1.5">
                Press <Kbd shortcut="transactions.new" /> to add the first one.
              </p>
            )}
          </div>
        )}
        {transactions.length > 0 && shown.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-muted">
            <p>No transactions match these filters.</p>
            <ActionButton variant="secondary" onAction={() => setFilters(noFilters)}>
              Reset filters
            </ActionButton>
          </div>
        )}
        <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(renderItem)}
        </div>
      </div>
    </section>
  );
}

/** Until the editor has been measured: roughly its height with the footer, in pixels. */
const EDITOR_ESTIMATE = 128;

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}
