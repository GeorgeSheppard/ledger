import { useCallback, useRef, useState } from 'react';
import { FloatingPanel } from './FloatingPanel';
import { MenuItemList, type MenuItem } from './Menu';

export interface ContextMenuState {
  x: number;
  y: number;
  label: string;
  items: readonly MenuItem[];
}

/**
 * A right-click menu: the same list as `Menu`, opened at the pointer. Render it while a
 * `ContextMenuState` is set and clear that state in `onClose`. Escape and arrow keys work as in
 * `Menu`; Escape does not also clear the page's selection.
 */
export function ContextMenu({ menu, onClose }: { menu: ContextMenuState; onClose(): void }) {
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => onClose(), [onClose]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (['Escape', 'Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key))
      event.nativeEvent.stopPropagation();
    if (event.key === 'Escape') return onClose();
    if (event.key === 'Tab') return onClose();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const enabled = [
      ...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []),
    ];
    const index = enabled.indexOf(document.activeElement as HTMLElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    enabled[(index + step + enabled.length) % enabled.length]?.focus();
    event.preventDefault();
  };

  return (
    <>
      {/* A zero-size point at the pointer for the panel to hang off. */}
      <span
        ref={setAnchor}
        aria-hidden="true"
        className="pointer-events-none fixed size-0"
        style={{ left: menu.x, top: menu.y }}
      />
      <FloatingPanel
        anchor={anchor}
        onDismiss={dismiss}
        placement="bottom-start"
        className="min-w-56 p-1"
        maxHeight="24rem"
        onPlaced={() =>
          list.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()
        }
      >
        <div ref={list} role="menu" aria-label={menu.label} onKeyDown={onKeyDown}>
          <MenuItemList items={menu.items} onPicked={onClose} />
        </div>
      </FloatingPanel>
    </>
  );
}
